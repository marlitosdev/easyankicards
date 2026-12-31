/* =====================================================================
 * LEI SECA — a lei como documento, não como campo de texto
 *
 * Até aqui a "lei seca" era uma segunda caixa de texto pendurada no
 * tópico. Funcionava, e por isso mesmo não servia para muita coisa: era
 * um resumo mais pobre, sem marcas, sem cartões, sem questões.
 *
 * DUAS COISAS ESTAVAM ERRADAS NA RAIZ, e este arquivo existe para
 * corrigir as duas.
 *
 * 1. A LEI É DA LEI, NÃO DO TÓPICO.
 *    A Lei 4.320 atende, no edital do TCE-PE, pelo menos cinco tópicos:
 *    receita pública, despesa pública, restos a pagar, créditos
 *    adicionais e exercício financeiro. Guardada por tópico, ela seria
 *    colada cinco vezes — cinco cópias que envelhecem separadamente,
 *    cinco lugares para marcar a mesma pegadinha, e nenhuma resposta
 *    para "onde eu parei de ler a 4.320?". Aqui a lei vira entidade
 *    própria, com número, fonte e data, e os tópicos apontam PARA ela.
 *
 * 2. A LEI TEM ESTRUTURA QUE O RESUMO NÃO TEM — O ARTIGO.
 *    Um resumo é prosa: só dá para medir por caractere e por rolagem.
 *    Uma lei é uma lista numerada e estável, que a banca cita pelo nome
 *    ("art. 167, IV"). Reconhecer esse número é o que destrava tudo o
 *    mais: parar no art. 35 e voltar nele, gerar lacuna de um artigo,
 *    contar em quantas questões o art. 167 apareceu, ler o Capítulo III
 *    hoje e o IV amanhã.
 *
 * Este arquivo é só leitura de texto e armazenamento — nada de tela.
 * A tela fica em lei-ui.js, e é ela que pode ser trocada sem risco.
 * ===================================================================== */

const LEIS_CHAVE = "eac_leis";

/* ---------------------------------------------------------------------
 * PARTE 1 — LER A LEI
 * ------------------------------------------------------------------ */

/* CABEÇALHO DE ARTIGO.
 * O texto oficial escreve de várias formas e todas aparecem quando se
 * copia do Planalto ou de um PDF:
 *
 *   Art. 1º   Art. 1o   Art. 1   Artigo 1.   Art. 5º-A   Art. 167.
 *
 * O "º" às vezes vem como "o" solto (PDF que perdeu o ordinal) e às
 * vezes como "°" (grau, não ordinal — colagem de Word). Aceitar os três
 * não é frescura: recusar um deles faz a lei inteira virar um bloco só,
 * e aí nada nesta pasta funciona. */
/* (v18.98.0) DOIS SUFIXOS: o Código Penal tem "Art. 359-M-A" e "359-M-B" (Lei 15.402/2026) — artigos novos
 * ENTRE o 359-M e o 359-N. Lido só até "359-M", os três viravam "o 359-M repetido 3 vezes", e escolher um apagava os
 * outros dois. O 2º sufixo só vale COLADO e sem letra depois: "Art. 359-M - A pena…" continua sendo texto. */
const LEI_RE_ARTIGO =
  /^[\s>*]*Art(?:\.|igo)?\s*(\d{1,4}(?:\s*[ºo°ª])?(?:\s*[-–]\s*[A-Z])?(?:[-–][A-Z](?![A-Za-zÀ-ú]))?)\s*[.\-–—)]?\s*/i;
/* o mesmo cabeçalho SEM a letra depois do número: para onde o leitor vai quando decide que a letra
 * é a primeira palavra do texto ("Art. 3º - A Dívida…" → art. 3º) */
const LEI_RE_ARTIGO_SEM_SUFIXO = /^[\s>*]*Art(?:\.|igo)?\s*(\d{1,4}(?:\s*[ºo°ª])?)\s*[.\-–—)]?\s*/i;

/* CABEÇALHO DE DIVISÃO (título, capítulo, seção…).
 * Serve para dois fins: partir a lei em blocos de leitura e dizer, ao
 * lado do artigo, em que parte da lei ele está — "art. 35, no capítulo
 * do exercício financeiro" localiza muito melhor que "art. 35". */
/* O número da divisão pode vir por extenso ("LIVRO PRIMEIRO", "TÍTULO SEGUNDO" — o CTN e os códigos
 * antigos), em romano com letra colada ("TÍTULO V-A"), em romano, "único" ou em algarismos. Cada
 * alternativa fecha com "não vem letra depois": sem isso "C" de "CÍVICO" virava o romano 100.
 * (19.205.0) O espaço entre a palavra e o número pode faltar: o PDF consolidado do CTM de Caruaru traz "CAPÍTULOV",
 * "SUBTÍTULOII", "SUB-TÍTULOIII". O "não vem letra depois" continua barrando palavras ("LIVRO DIREITO" não casa). */
const LEI_RE_DIVISAO =
  /^[\s>*]*(LIVRO|PARTE|T[ÍI]TULO|SUB-?T[ÍI]TULO|CAP[ÍI]TULO|SE[ÇC][ÃA]O|SUBSE[ÇC][ÃA]O)\s*((?:PRIMEIR|SEGUND|TERCEIR|QUART|QUINT|SEXT|S[ÉE]TIM|OITAV|NON|D[ÉE]CIM)[OA](?![A-Za-zÀ-ú])|[IVXLCDM]+(?:-[A-Z])?(?![A-Za-zÀ-ú])|[ÚU]NIC[AO](?![A-Za-zÀ-ú])|\d{1,3}[ªº]?(?![A-Za-zÀ-ú0-9]))[\s.:\-–—]*(.*)$/i;

/* Divisão SEM número, escrita numa linha só: "Disposições Finais e Transitórias", "PARTE GERAL".
 * Só estas frases: uma linha qualquer em maiúsculas não é divisão. */
const LEI_RE_DIVISAO_LIVRE =
  /^[\s>*]*(DISPOSI[ÇC][ÕO]ES\s+(?:FINAIS|TRANSIT[ÓO]RIAS|PRELIMINARES)(?:\s+E\s+(?:FINAIS|TRANSIT[ÓO]RIAS|GERAIS))?|PARTE\s+(?:GERAL|ESPECIAL)|ATO\s+DAS\s+DISPOSI[ÇC][ÕO]ES\s+CONSTITUCIONAIS\s+TRANSIT[ÓO]RIAS)\s*$/i;

/* A nota "(Redação dada pela LC 227, de 2026)" não é o NOME do capítulo. */
const LEI_RE_NOTA_DIVISAO =
  /\(\s*(?:Reda[çc][ãa]o\s+dada|Inclu[íi]d[oa]|Revogad[oa]|Vetad[oa]|Vide|Vig[êe]ncia|Produ[çc][ãa]o\s+de\s+efeito|Renumerad[oa])[^)]*\)/gi;

/* Quanto mais alto o nível, mais fundo na árvore: Parte › Livro › Título › Subtítulo › Capítulo › Seção › Subseção.
 * (19.205.0) O SUBTÍTULO (também "SUB-TÍTULO") fica entre o Título e o Capítulo: o CTM de Caruaru divide o Livro II em
 * subtítulos (um por tributo). Sem ele, "SUBTÍTULO I / DO IMPOSTO SOBRE SERVIÇOS…" virava "título dentro do artigo" e os
 * capítulos do IPTU caíam no mesmo Título do ISS (dois "CAPÍTULO I — DA INCIDÊNCIA" seguidos). */
const LEI_NIVEL_DIVISAO = { PARTE: 1, ATO: 1, LIVRO: 2, TITULO: 3, DISPOSICOES: 3, SUBTITULO: 3.5, CAPITULO: 4, SECAO: 5, SUBSECAO: 6 };

/* (19.205.0) O FECHO DA LEI: "Palácio Jaime Nejaim, 05 de janeiro de 2009; 188º da Independência; 121º da República.",
 * e depois o nome de quem assina, o cargo ("Prefeito") e a nota de autoria. Isso não é texto do último artigo: daqui em
 * diante as linhas ficam fora da leitura (como o preâmbulo), até o próximo artigo ou divisão. Sem isto "JOSÉ QUEIROZ DE
 * LIMA" e "O PROJETO … É DE AUTORIA DO PODER EXECUTIVO" apareciam como "título dentro do artigo" no art. 523. */
/* (19.210.0) uma linha do bloco de assinaturas do fim da lei (ver leiLerLei, fechoAssin) */
const LEI_CARGO_ASSIN = "(?:Prefeit[oa]|Vice-?Prefeit[oa]|Secret[áa]ri[oa]|Procurador[a]?|Chefe|Governador[a]?|Presidente|Ministr[oa]|Vereador[a]?|Controlador[a]?)";
const LEI_RE_ASSIN = [
  new RegExp("^" + LEI_CARGO_ASSIN + "\\b[^.;:]{0,70}$", "i"),                      /* "Prefeito", "Procurador Geral do Município" */
  new RegExp("^[A-ZÀ-ÚÇ'´ .-]{3,70}\\s+" + LEI_CARGO_ASSIN + "\\b[^.;:]{0,70}$"),  /* "ANDREA RIBEIRO LIMA Secretária da Fazenda" */
  /^[A-ZÀ-ÚÇ'´ .-]{2,70}$/,                                                          /* "RODRIGO PINHEIRO", "DOS" */
  /* "Rodrigo Pinheiro"; (19.238.1) até 9 partes e o "e" entre sobrenomes: um dos nomes que assinam a LC 214 tem 7
   * partes ("Ana Beatriz Joana da Costa Ramos de Lima", no teste) — e, com o limite de 6, a leitura do bloco parava nela e o fecho inteiro
   * ("Brasília…", o presidente, os ministros) ficava dentro do art. 544 */
  /^[A-Z][a-zà-ú]+(?:\s+(?:d[aeo]s?|e|[A-ZÀ-Ú][a-zà-ú]+)){1,8}$/,
  /Assinado de forma|^digital(?:\s+por)?\b|^por\s+[A-ZÀ-Ú]{2}|Dados:\s*\d{4}[./-]\d{2}[./-]\d{2}|^\d{1,2}:\d{2}:\d{2}\s*[-+]\d{2}'?\d{2}'?$/i,
  /^[A-ZÀ-ÚÇ ]+:\s*\d{3,}/,                                                          /* "NOME:00000000000 Dados: …" (o selo) */
  /^[\d\s]{1,15}$/, /^[A-ZÀ-Ú0-9]{2,24}$/,                                           /* pedaços do selo ("440", "47R24O40DRIGO") */
  /^[*_\-–—=.\s]{1,20}$/,                                                            /* (19.238.1) o "*" solto no fim da página do Planalto (LC 227) */
  /^(?:Pal[áa]cio|Gabinete)\b.{0,160}$/i,
  /^(?:Registre-se|Publique-se|Cumpra-se)/i,
  /autoria|Poder Executivo|n[ãa]o substitui o (?:original|publicado)|Leis\.org|^https?:/i,
];
function leiEhLinhaDeAssinatura(s) {
  const y = String(s || "").trim();
  if (!y || y.length > 180) return false;
  if (/^Art\.?\s*\d|^§|^Par[áa]grafo|^[IVXLCDM]+\s*[-–—.)]/i.test(y)) return false;
  return LEI_RE_FECHO.test(y) || LEI_RE_ASSIN.some((re) => re.test(y));
}
const LEI_RE_FECHO = /\d{1,3}\s*[ºo°]\s*(?:anivers[áa]rio\s+)?da\s+Independ[êe]ncia\b/i;

/* O número do artigo como se MOSTRA: sem espaços, e com o ordinal escrito como ordinal. Texto de PDF
 * traz "42O" (letra O) ou "1o"/"1°" no lugar do "º": é o mesmo artigo, e o "42O" ia para o mapa. */
function leiNumCruLimpo(bruto) {
  /* (19.227.0) também antes do sufixo: "8o-A" (Planalto) e "8O-A" (PDF) mostram "8º-A" */
  return String(bruto).replace(/\s+/g, "").replace(/(\d)[oO°]$/, "$1º").replace(/(\d)[oO°](?=[-–][A-Za-z])/, "$1º");
}

/* Ordinal do artigo: "1º" e "1" são o MESMO artigo escrito de dois
 * jeitos. Sem normalizar, "onde parei" gravado como "1º" nunca mais
 * encontraria o artigo lido de um texto que escreve "1".
 *
 * (19.227.0) O ORDINAL ANTES DO SUFIXO TAMBÉM SAI: "8o-A" (como o Planalto escreve na LC 116), "8º-A" (como a citação
 * escreve) e "8-A" são o MESMO artigo. Antes o ordinal só saía do fim, e o art. 8º-A virava três identidades — "8O-A"
 * no texto, "8º-A" numa citação, "8-A" noutra —, e a citação "art. 8º-A" não achava o artigo "Art. 8o-A". O que já
 * estava guardado com o número antigo é renomeado por leisMigrarNumOrdinal. */
function leiNumNormal(bruto) {
  return String(bruto || "")
    .replace(/\s+/g, "")
    .replace(/(\d)[ºo°ª]$/i, "$1")
    .replace(/(\d)[ºo°ª](?=[-–][A-Za-z])/i, "$1")
    .replace(/[–]/g, "-")
    .toUpperCase();
}

/* (19.227.0) o que foi guardado com o número antigo ("8O-A", "8º-B") passa ao novo ("8-A", "8-B"): notas por artigo,
 * alterações, repetidos conferidos, "onde parei" e os ★ importantes. Roda ao carregar as leis (e de novo após restaurar
 * um backup antigo): só lê as chaves e só grava se algo mudou. Chave nova que já existe não é sobrescrita. */
const LEI_RE_NUM_ORD_SUFIXO = /\d[ºoO°ª]\s*[-–][A-Za-z]/;
function leiMigrarNumOrdinal(l) {
  const campos = {};
  if (!l || typeof l !== "object") return { mudou: false, campos };
  const velho = (k) => LEI_RE_NUM_ORD_SUFIXO.test(String(k == null ? "" : k));
  const mapa = (o) => {
    if (!o || typeof o !== "object" || Array.isArray(o) || !Object.keys(o).some(velho)) return null;
    const r = {};
    Object.keys(o).forEach((k) => { if (!velho(k)) r[k] = o[k]; });
    Object.keys(o).forEach((k) => { if (velho(k)) { const nk = leiNumNormal(k); if (r[nk] === undefined) r[nk] = o[k]; } });
    return r;
  };
  const na = mapa(l.notasArtigos);
  if (na) campos.notasArtigos = na;
  const al = mapa(l.alteracoes);
  if (al) campos.alteracoes = al;
  if (Array.isArray(l.repetidosOk) && l.repetidosOk.some(velho)) {
    campos.repetidosOk = l.repetidosOk.map((k) => (velho(k) ? leiNumNormal(k) : k)).filter((x, i, a) => a.indexOf(x) === i);
  }
  if (velho(l.parei)) campos.parei = leiNumNormal(l.parei);
  return { mudou: Object.keys(campos).length > 0, campos };
}
function leisMigrarNumOrdinal() {
  let n = 0;
  try {
    const tudo = leisLerTudo();
    Object.keys(tudo).forEach((id) => {
      const m = leiMigrarNumOrdinal(tudo[id]);
      if (m.mudou) { tudo[id] = Object.assign({}, tudo[id], m.campos); n++; }
    });
    if (n && !leisGravarTudo(tudo)) return -1;
  } catch (e) { return -1; }
  /* os ★ importantes (lei-importantes.js): { "lei|edital": { arts: { num: … } } } */
  try {
    const raw = localStorage.getItem("eac_lei_importantes");
    if (raw && LEI_RE_NUM_ORD_SUFIXO.test(raw)) {
      const o = JSON.parse(raw);
      let mi = false;
      Object.keys(o || {}).forEach((k) => {
        const arts = o[k] && o[k].arts;
        if (!arts) return;
        Object.keys(arts).forEach((a) => {
          if (!LEI_RE_NUM_ORD_SUFIXO.test(a)) return;
          const na = leiNumNormal(a);
          if (arts[na] === undefined) arts[na] = arts[a];
          delete arts[a];
          mi = true;
        });
      });
      if (mi) { localStorage.setItem("eac_lei_importantes", JSON.stringify(o)); n++; }
    }
  } catch (e) {}
  if (n > 0) { try { if (typeof reg === "function") reg("LEI", "números de artigo com ordinal antes do sufixo renomeados (8O-A → 8-A)", n + " lei(s)/lista(s)"); } catch (e) {} }
  return n;
}

/* Peso para ordenar. O art. 5º-A vem DEPOIS do 5º e ANTES do 6º — é
 * assim que a lei numera artigo acrescentado por emenda, e ordenar como
 * texto ("10" antes de "5") embaralharia a lei inteira. */
function leiNumOrdem(num) {
  /* (19.157.0) o ordinal ANTES do sufixo não conta para a ORDEM: "8o-A" e "8º-B" (o Planalto escreve assim) são o 8-A e
   * o 8-B. Sem isto os dois ficavam sem ordem (999999): o Art. 9 que vem depois parecia voltar na numeração, era lido
   * como remissão, juntado à linha de cima — e sumia da lei. Só a ORDEM: a identidade do artigo (leiNumNormal, chave de
   * notas, marcador e vínculos já guardados) continua a mesma. */
  /* (19.227.0) leiNumNormal já tira esse ordinal; a troca fica para números guardados antes disso */
  const n = leiNumNormal(num).replace(/(\d)[ºO°ª](?=-)/, "$1");
  const m = n.match(/^(\d+)(?:-([A-Z]))?(?:-([A-Z]))?$/);
  if (!m) return 999999;
  return Number(m[1]) * 100 + (m[2] ? (m[2].charCodeAt(0) - 64) : 0) + (m[3] ? (m[3].charCodeAt(0) - 64) / 100 : 0);
}

/* EMENTA — a primeira frase do artigo, que é o que ele promete.
 * É o que aparece no modo recitar e na lista de artigos: "Art. 167 —
 * São vedados:" já diz do que se trata sem entregar os incisos. */
function leiEmenta(texto, limite) {
  const lim = limite || 90;
  const limpo = String(texto || "").replace(/\s+/g, " ").trim();
  if (!limpo) return "";
  /* corta no primeiro ponto final, dois-pontos ou ponto-e-vírgula que
   * feche uma frase — ":" é comum e importante ("São vedados:") */
  const m = limpo.match(/^(.{10,}?[.:;])(\s|$)/);
  const frase = m ? m[1] : limpo;
  return frase.length > lim ? frase.slice(0, lim - 1).trim() + "…" : frase;
}

/* O CORAÇÃO: transformar o texto colado numa lista de artigos.
 *
 * Devolve, para cada artigo: o número (cru e normalizado), a ementa, o
 * texto completo com os incisos e parágrafos que vêm abaixo dele, a
 * linha onde começa (para o editor saber onde rolar) e a divisão em que
 * está. Tudo que vem ANTES do primeiro artigo (ementa da lei, preâmbulo,
 * "O PRESIDENTE DA REPÚBLICA…") fica de fora da lista — não é artigo e
 * contaria como um, estragando toda a numeração. */
/* ARTIGOS REVOGADOS EM GRUPO.
 * Texto consolidado de lei escreve "Arts. 12 a 15 (Revogados pela LC 9/2010)" numa
 * linha só, no lugar de quatro artigos. O leitor só conhecia "Art. N": lia "Art. 12"
 * com o resto ("a 15 (Revogados…)") como texto, e depois do 12 vinha o 16 — uma
 * LACUNA de numeração que não existe, criticada como erro do leitor. Agora a
 * linha vira UM item que cobre a faixa (faixaFim), marcado como revogado. Só vale
 * com a palavra "revogad…", "vetad…" ou "suprimid…" na própria linha: "Art. 12 e
 * 13 obrigam…" é artigo. */
/* (19.351.0) O PONTO DEPOIS DO NÚMERO. O texto compilado do Planalto escreve "Arts. 112. a 115. (Revogados…)" e
 * "Arts. 65. e 66. (Revogados…)" — o mesmo ponto do "Art. 112. Texto". Sem aceitar esse ponto, a linha não virava
 * faixa e o Decreto-Lei 9.760/1946 mostrava cinco "faltam" que são só artigos revogados. */
const LEI_RE_FAIXA = /^[\s>*]*(Arts?\.?|Artigos)\s*(\d{1,4})\s*[ºo°ª]?(?:-([A-Z]))?\.?\s*(?:,|\be\b|\ba\b|\bao\b|até|–|-)\s*(?:o\s+)?(?:Arts?\.?\s*)?(\d{1,4})/i;

function leiLerFaixaRevogada(linha) {
  const s0 = String(linha || "");
  const m = s0.match(LEI_RE_FAIXA);
  if (!m) return null;
  const k = s0.search(/revogad|vetad|suprimid/i);
  if (k < 0) return null;
  const nums = (s0.slice(0, k).match(/\d{1,4}/g) || []).map(Number);
  if (nums.length < 2) return null;
  const ini = Math.min.apply(null, nums), fim = Math.max.apply(null, nums);
  if (fim - ini > 400) return null;
  const sufixo = m[3] ? "-" + m[3] : "";
  return { num: leiNumNormal(m[2] + sufixo), numCru: m[2] + sufixo + " a " + fim, fim, ini,
    rotulo: "Arts. " + ini + " a " + fim, len: m[0].length };
}

/* "Art. 178 - A isenção, salvo…" É O ARTIGO 178, não o 178-A.
 *
 * O CTN escreve o artigo 178 assim (hífen com espaços e o artigo "A" logo depois). A regex lê
 * "- A" como sufixo de letra, e o leitor criava um "178-A" que não existe, deixando o 178 de fora
 * da numeração. O sufixo de verdade vem colado ("Art. 178-A") ou, com espaços, seguido de outro
 * começo de frase (maiúscula, número, aspas) ou do fim da linha. Letra minúscula, ou letra seguida
 * de palavra em minúscula, é o artigo/pronome "a": fica no texto. */
/* (v19.132.0) MAIÚSCULA NÃO BASTA: "Art. 3º - A Dívida Ativa…" (Lei 6.830), "Art. 33 - O Juízo…",
 * "Art. 39 - A Fazenda…" — a palavra depois da letra vem maiúscula e mesmo assim a letra é o
 * artigo "a"/"o". Antes o leitor criava os artigos fantasmas 3-A, 33-O, 37-O e 39-A — e só o
 * 3º-A aparecia na crítica (os outros vinham "em sequência" e passavam em silêncio).
 * A letra espaçada só é do número quando a palavra seguinte NÃO PODE seguir o artigo "a":
 * preposição, conjunção ou advérbio ("Art. 18 - A Para fins…" é o 18-A, porque "a para" não
 * existe). Se é uma palavra que segue o artigo ("Dívida", "Juízo", "Fazenda", "União"), a letra
 * fica no texto. Errar para o lado do texto faz o número repetir (a conferência de repetidos
 * avisa); errar para o lado da letra cria um artigo fantasma em sequência, que ninguém aponta. */
const LEI_RE_SEM_ARTIGO =
  /^(para|com|sem|sob|sobre|contra|entre|mediante|conforme|consoante|perante|segundo|em|de|do|da|dos|das|por|pelo|pela|pelos|pelas|ate|apos|desde|se|como|quando|onde|enquanto|e|ou|mas|nem|salvo|exceto|senao|pois|portanto|contudo|todavia|logo|ja|tambem|ainda)$/;
/* =====================================================================
 * (19.134.0) QUANDO A LETRA DEPOIS DO NÚMERO NÃO É DÚVIDA
 *
 * A 19.132.0 pôs à vista cada "número com letra" que o leitor decidiu — e, na Lei 6.830, a tela passou a listar 40
 * artigos para conferir: TODOS os que vêm no estilo "Art. 2º - Constitui…", inclusive aqueles em que a "letra" é só a
 * primeira letra de uma palavra. Conferência que pergunta tudo não confere nada. Cada ajuste "sufixo" em que o leitor
 * tirou a letra ganha `semDuvida` quando:
 *  1. a letra é o começo de uma PALAVRA ("- Constitui", "- Em", "- Não", "- Os"): sufixo de artigo é uma letra sozinha;
 *  2. a letra está sozinha ("- A Dívida", "- O Juízo"), mas o traço depois do número é o ESTILO da lei (a maioria dos
 *     artigos vem assim, e são pelo menos 5) e não existe outro artigo com o mesmo número — um 3º-A de verdade vem
 *     depois de um 3º.
 * O que o leitor MANTEVE com letra ("Art. 18 - A Para fins…" → 18-A) e o que a pessoa trocou nunca são "sem dúvida".
 * O ajuste continua existindo (o mapa da lei mostra todos); só a revisão da colagem deixa de perguntar por estes.
 * ===================================================================== */
const LEI_RE_TRACO_ESTILO = /^[\s>*]*Art(?:\.|igo)?\s*\d{1,4}\s*[ºo°ª]?\s*[-–]\s+\S/i;
const LEI_RE_LETRA_EM_PALAVRA = /^[\s>*]*Art(?:\.|igo)?\s*\d{1,4}\s*[ºo°ª]?\s*[-–]\s*[A-Za-zÀ-ú]{2}/i;
function leiSufixosSemDuvida(ajustes, artigos, linhas) {
  const sufs = (ajustes || []).filter((a) => a && a.tipo === "sufixo");
  if (!sufs.length) return 0;
  const arts = artigos || [];
  const noEstilo = arts.filter((a) => LEI_RE_TRACO_ESTILO.test(String((linhas || [])[a.linha - 1] || ""))).length;
  const estilo = noEstilo >= 5 && noEstilo >= arts.length * 0.6;
  const vezes = {};
  arts.forEach((a) => { vezes[a.num] = (vezes[a.num] || 0) + 1; });
  let n = 0;
  sufs.forEach((a) => {
    a.semDuvida = false;
    if (a.manteve || a.recusado) return;
    const crua = String((linhas || [])[a.linha - 1] || a.antes || "");
    const base = leiNumNormal(a.para);
    if (LEI_RE_LETRA_EM_PALAVRA.test(crua)) a.semDuvida = true;
    else if (estilo && (vezes[base] || 0) <= 1) a.semDuvida = true;
    if (a.semDuvida) n++;
  });
  return n;
}

function leiCasarArtigo(linha) {
  const s = String(linha == null ? "" : linha);
  const a = s.match(LEI_RE_ARTIGO);
  if (!a) return null;
  const suf = a[1].match(/[-–]\s*([A-Za-z])$/);
  if (!suf) return a;
  if (!/\s[-–]|[-–]\s/.test(a[1])) return a;             /* colado ("178-A"): sufixo de verdade */
  const resto = s.slice(a[0].length);
  const proxima = (resto.match(/^\s*(\S)/) || [])[1] || "";
  let letraNoTexto = suf[1] !== suf[1].toUpperCase() || (proxima && proxima !== proxima.toUpperCase());
  if (!letraNoTexto && /[A-Za-zÀ-ú]/.test(proxima)) {
    const palavra = (resto.match(/^\s*([A-Za-zÀ-ú]+)/) || [])[1] || "";
    const plana = palavra.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    if (!LEI_RE_SEM_ARTIGO.test(plana)) letraNoTexto = true;
  }
  if (!letraNoTexto) return a;
  return s.match(LEI_RE_ARTIGO_SEM_SUFIXO) || a;
}

/* Separa o NOME de uma divisão das notas de alteração que vêm coladas nele. */
function leiNomeDaDivisao(bruto) {
  const notas = [];
  let link = "";
  const cru = String(bruto == null ? "" : bruto).replace(/\s+/g, " ").trim();
  const nome = String(bruto == null ? "" : bruto)
    .replace(LEI_RE_NOTA_DIVISAO, (m) => { notas.push(m.replace(/\s+/g, " ").trim()); return " "; })
    .replace(/\s+/g, " ").replace(/^[\s.:\-–—]+|[\s.:\-–—]+$/g, "")
    /* o texto de um link do Planalto que veio junto ("… REFORMA AGRÁRIA Regulamento") não é o nome. Só
     * quando vem depois de uma palavra em MAIÚSCULAS: "Da Vigência" e "Do Regulamento Geral" são nomes */
    .replace(/([A-ZÀ-Ú]{2,})\s+(Regulamento|Regulamenta[çc][ãa]o|Vig[êe]ncia)$/, (m, a, w) => { link = w; return a; });
  return { nome, nota: notas.join(" "), link, bruto: cru };
}

/* O CORAÇÃO: lê o texto e devolve os artigos e as DIVISÕES (Parte › Livro › Título › Capítulo ›
 * Seção), com a árvore montada. Cada divisão tem um id ESTÁVEL — o caminho por tipo e número, não
 * o nome: "TITULO I>CAPITULO I#2" é o segundo "Capítulo I" dentro do Título I. É esse id que marca
 * "capítulo lido", e é por ele que dois "CAPÍTULO I — Disposições Gerais" deixam de ser o mesmo. */
function leiLerLei(texto, opc) {
  const linhas = String(texto || "").split("\n");
  const artigos = [];
  const divisoes = [];
  /* OS AJUSTES DO LEITOR. Tudo o que ele muda ou deixa de fora ao ler — separar a nota de alteração do
   * nome, tirar o texto de link, ler "42O" como "42º", ler "Art. 178 - A isenção" como o art. 178, e as
   * linhas que não entram em artigo nenhum — vira um item em `ajustes`: o id, o tipo, a linha, o texto de
   * antes e os campos de cada tipo (a tela monta a frase; o porquê é o do tipo).
   * `opc.recusados` ({id: true}) são os que a pessoa mandou MANTER NO ORIGINAL: o leitor não os faz.
   * Nada disso altera o texto guardado: é só o jeito de ler. */
  const rec = (opc && opc.recusados) || {};
  const ajustes = [];
  const fora = [];
  /* AS CITAÇÕES: as linhas dentro de um artigo citado (entre aspas) são texto do artigo que ALTERA, não artigos
   * desta lei. Cada bloco vira um ajuste "citacao": a pessoa pode mandar tratar como texto comum. */
  const cit = leiLerCitacoes(linhas, rec);
  const citadas = cit.citadas;
  const cortaAj = (x, n) => String(x == null ? "" : x).replace(/\s+/g, " ").trim().slice(0, n);
  let atual = null;
  let divisao = null;
  /* O Planalto quebra o cabeçalho em duas linhas com muita frequência:
   *
   *   CAPÍTULO II
   *   Da Receita
   *
   * A segunda linha é o nome do capítulo. Sem esperar por ela, o bloco
   * de leitura se chamaria "CAPÍTULO II" — um algarismo romano nu, que
   * não diz do que trata e não ajuda a escolher o que ler hoje. */
  let esperaNome = false;
  const pilha = [];
  const vezes = {};
  const RE_LINK = /([A-ZÀ-Ú]{2,})\s+(?:Regulamento|Regulamenta[çc][ãa]o|Vig[êe]ncia)$/;

  const rotular = (d) => { d.rotulo = (d.rotuloBase + (d.nome ? " — " + d.nome : "")).trim(); };
  const abrir = (tipo, num, base, nome, nota, linha) => {
    const nivel = LEI_NIVEL_DIVISAO[tipo] || 4;
    while (pilha.length && pilha[pilha.length - 1].nivel >= nivel) pilha.pop();
    const pai = pilha.length ? pilha[pilha.length - 1] : null;
    const chave = num ? tipo + " " + num : tipo + "|" + base.toUpperCase().replace(/\s+/g, " ");
    const k = (pai ? pai.id : "") + "|" + chave;
    vezes[k] = (vezes[k] || 0) + 1;
    const d = { id: (pai ? pai.id + ">" : "") + chave + (vezes[k] > 1 ? "#" + vezes[k] : ""),
      tipo, nivel, num, nome, nota, rotuloBase: base, rotulo: "", linha, pai, caminho: [] };
    rotular(d);
    divisoes.push(d);
    pilha.push(d);
    return d;
  };

  /* põe o que veio numa linha de cabeçalho ou de nome no nome da divisão, e registra os ajustes:
   * a nota separada e o texto de link tirado. Recusado = fica como veio, na ordem em que veio. */
  const aplicarNome = (div, n, numLinha, linhaCrua) => {
    const rNota = !!rec["nota:" + div.id], rLink = !!rec["link:" + div.id];
    let parte = n.nome;
    if (n.nota && rNota) parte = rLink ? n.bruto : n.bruto.replace(RE_LINK, "$1");
    else if (n.link && rLink) parte = (n.nome + " " + n.link).trim();
    div.nome = [div.nome, parte].filter(Boolean).join(" ");
    div.nota = rNota ? "" : [div.nota, n.nota].filter(Boolean).join(" ");
    rotular(div);
    const registra = (tipo, extra, recusado) => {
      const id = tipo + ":" + div.id;
      const ja = ajustes.filter((x) => x.id === id)[0];
      if (ja) {
        ja.antes = cortaAj(ja.antes + " / " + linhaCrua, 200);
        if (extra.nota) ja.nota = cortaAj([ja.nota, extra.nota].filter(Boolean).join(" "), 200);
        return;
      }
      ajustes.push(Object.assign({ id, tipo, linha: numLinha, linhaFim: numLinha, antes: cortaAj(linhaCrua, 200),
        recusado, divId: div.id, rotulo: div.rotuloBase, nome: "" }, extra));
    };
    if (n.nota) registra("nota", { nota: cortaAj(n.nota, 200) }, rNota);
    if (n.link) registra("link", { link: n.link }, rLink);
  };
  let aguardaNome = false;         /* a divisão aberta ainda espera o NOME (só veio a nota, ou nada) */
  /* (19.205.0) O NOME QUE CONTINUA NA LINHA SEGUINTE: "SUB-TÍTULO III / DO IMPOSTO SOBRE A TRANSMISSÃO … DE BENS IMÓVEIS E DE
   * / DIREITOS A ELES RELATIVOS". Nome que termina em preposição ou "E" não acabou: a próxima linha em maiúsculas (que não
   * é divisão nem artigo) entra nele. Antes ela caía fora da leitura e o nome ficava cortado. */
  let continuaNome = false;
  /* quantas linhas com texto vêm DEPOIS de cada uma (para o fecho: só é fecho o que está no fim) */
  const fechoRestam = new Array(linhas.length).fill(0);
  for (let k = linhas.length - 2, c = 0; k >= 0; k--) { if (String(linhas[k + 1] || "").trim()) c++; fechoRestam[k] = c; }
  /* (19.210.0) O BLOCO DE ASSINATURAS no fim do texto, lido de baixo para cima: nomes em maiúsculas, cargos ("Prefeito",
   * "Secretária da Fazenda", "Procurador Geral do Município"), os pedaços do selo de assinatura digital ("Assinado de
   * forma digital por…", "NOME:00000000000", "Dados: 2023.05.08", "11:07:15 -03'00'") e a linha "Palácio…". Nos
   * decretos de Caruaru assinados digitalmente o selo embaralha a linha do "da Independência", e o fecho só se reconhece
   * por esse bloco. Ele sai do último artigo (fica fora da leitura, como o preâmbulo). */
  const fechoAssin = new Array(linhas.length).fill(false);
  for (let k = linhas.length - 1, n = 0; k >= 0 && n < 25; k--) {
    const y = String(linhas[k] || "").trim();
    if (!y) continue;
    if (!leiEhLinhaDeAssinatura(y)) break;
    fechoAssin[k] = true; n++;
  }
  /* a linha do "da Independência" é fecho também quando o que vem depois dela, até o fim, é só o bloco de assinaturas
   * (o selo digital passa das 8 linhas) */
  const fechoAssinDepois = (i) => { for (let k = i + 1; k < linhas.length; k++) { if (String(linhas[k] || "").trim()) return fechoAssin[k]; } return true; };
  const RE_NOME_CONTINUA = /\s(?:DE|DA|DO|DAS|DOS|E|NA|NO|NAS|NOS|EM|AO|AOS|À|ÀS|PARA|COM|POR|SOBRE)$/;
  const conferirContinua = () => { continuaNome = !!(divisao && divisao.nome && RE_NOME_CONTINUA.test(String(divisao.nome).trim())); };
  /* (19.245.0) O NOME PARTIDO PELO PDF EM QUALQUER PONTO: "TÍTULO III - DOS REGIMES … DE BAGAGEM E DE REMESSAS / INTERNACIONAIS, DAS
   * ZONAS … DOS REGIMES DOS / BENS DE CAPITAL", "Seção I - Do Regime … Estrutura Portuária / (Reporto)", "Seção VIII - … por Famílias /
   * de Baixa Renda" (Resolução CGIBS 6). A quebra não cai depois de preposição, então a regra acima não via; as linhas ficavam
   * FORA da leitura e o nome cortado. Entre o cabeçalho e o 1º artigo (ou a próxima divisão) não há texto de lei: as linhas que
   * estão ali, curtas e sem cara de frase ou de dispositivo, são o resto do nome. Até 3 linhas e 300 caracteres; o nome em
   * MAIÚSCULAS só aceita continuação em maiúsculas (a nota entre parênteses não conta). */
  const RE_DISPOSITIVO_INICIO = /^(?:§|Par[áa]grafo\s|Art\.?\s|[IVXLCDM]+\s*[-–—)]|[a-z]\)\s|\d+\s*[-–—.)]\s)/;
  const nomeSegue = (i) => {
    if (!divisao || !divisao.nome || aguardaNome || atual) return false;
    const maiusc = !/[a-zà-ÿ]/.test(divisao.nome);
    /* a linha que COMEÇA como um nome ("DA LICENÇA PARA LOCALIZAÇÃO…", "Das Subvenções Sociais") é outro cabeçalho, sem número —
     * só continua o de cima se este acabou em vírgula ou "e" */
    const abreNome = /^(?:D[AOao]S?|DISPOSI[ÇC][ÕO]ES|Disposi[çc][õo]es)\s/.test(String(linhas[i] || "").trim());   /* "do Trabalho…" minúsculo continua */
    if (abreNome && !/(?:,|\s[Ee])$/.test(String(divisao.nome).trim())) return false;
    /* o PDF só parte a linha que ENCHEU a largura: depois de uma linha curta ("DO PROCESSO CONTENCIOSO FISCAL" / "PROCEDIMENTO
     * FISCAL", no CTM de Caruaru) o que vem é outro cabeçalho, sem número. Curta só continua se acabou em vírgula ou
     * preposição, ou se a de baixo começa em minúscula ou "(" */
    const curta = (divisao.ultLen || 0) < 45;
    const primeira = String(linhas[i] || "").trim();
    if (curta && !/[,]$/.test(String(divisao.nome).trim()) && !RE_NOME_CONTINUA.test(String(divisao.nome).trim().toUpperCase()) && !/^[a-zà-ÿ(]/.test(primeira)) return false;
    let n = 0, tot = 0;
    for (let k = i; k < linhas.length; k++) {
      const bruta = linhas[k];
      const y = String(bruta || "").trim();
      if (!y) continue;
      if (citadas.has(k + 1)) return false;
      if (LEI_RE_DIVISAO.test(bruta) || LEI_RE_DIVISAO_LIVRE.test(bruta) || leiCasarArtigo(bruta) || leiLerFaixaRevogada(bruta)) return n > 0;
      n++; tot += y.length;
      if (n > 3 || y.length > 200 || tot > 300 || /[.;:]$/.test(y) || RE_DISPOSITIVO_INICIO.test(y)) return false;
      if (maiusc && /[a-zà-ÿ]/.test(y.replace(LEI_RE_NOTA_DIVISAO, ""))) return false;
    }
    return false;
  };

  linhas.forEach((linha, i) => {
    if (citadas.has(i + 1)) {
      if (atual) {
        atual.linhas.push(linha);
        if (String(linha).trim()) atual.corpo += "\n" + linha;
      } else if (String(linha).trim()) fora.push({ linha: i + 1, texto: linha });
      return;
    }
    const d = linha.match(LEI_RE_DIVISAO);
    if (continuaNome && !d) {
      const cru = String(linha).trim();
      if (!cru) return;                      /* linha em branco: continua esperando o resto do nome */
      continuaNome = false;
      if (divisao && !leiCasarArtigo(linha) && cru.length <= 90 && /^[A-ZÀ-Ú][A-ZÀ-Ú0-9 ,\-–—]*$/.test(cru)) {
        divisao.nome = (divisao.nome + " " + cru).replace(/\s+/g, " ").trim();
        divisao.ultLen = cru.length;
        rotular(divisao);
        conferirContinua();
        return;
      }
    } else if (d) continuaNome = false;
    if (!d && esperaNome) {
      const cru = String(linha).trim();
      if (!cru) return;                      /* linha em branco: continua esperando */
      esperaNome = false;
      /* Depois de uma NOTA de alteração o nome pode ser mais longo (o Planalto escreve "Seção V /
       * (Redação dada pela EC 92/2016) / Do Tribunal Superior do Trabalho, dos Tribunais Regionais do
       * Trabalho e dos Juízes do Trabalho"): a linha de nome aceita mais caracteres nesse caso */
      /* (19.238.1) O NOME LONGO: "DAS COMPETÊNCIAS DO CGIBS E DAS DIRETRIZES PARA A COORDENAÇÃO DA FISCALIZAÇÃO E DA
       * COBRANÇA DO IBS" (LC 227), "Do Regime Tributário para Incentivo à Modernização e à Ampliação da Estrutura
       * Portuária (Reporto)" (LC 214) passam de 90 caracteres: ficavam fora da leitura e a divisão "sem nome" (24 na LC
       * 214). Começa como nome ("Do", "Das", "Disposições") e não termina como frase: é o nome, até 400 (o Título I do Livro III
       * da LC 214 tem 285). */
      const nomeLongo = cru.length <= 400 && /^(?:D[OA]S?|DISPOSI[ÇC][ÕO]ES)\s/i.test(cru) && !/[.;:]\s*$/.test(cru);
      const limite = divisao && divisao.nota ? 160 : 90;
      if (!leiCasarArtigo(linha) && (cru.length <= limite || nomeLongo) && divisao && aguardaNome) {
        const n = leiNomeDaDivisao(cru);
        aplicarNome(divisao, n, i + 1, linha);
        if (n.nome) divisao.ultLen = cru.length;
        /* a linha trouxe SÓ a nota (o nome vem na seguinte): continua esperando o nome */
        aguardaNome = !n.nome;
        conferirContinua();
        if (!n.nome) esperaNome = true;
        return;
      }
    }
    if (!d && String(linha).trim() && !citadas.has(i + 1) && nomeSegue(i)) {
      const n = leiNomeDaDivisao(String(linha).trim());
      /* o que sobra da nota do Planalto ("(Incluído pela LC 155) Produção de efeito") é texto de link, não nome */
      if (/^(?:Produ[çc][ãa]o\s+de\s+efeitos?|Vig[êe]ncia|Regulamento|Regulamenta[çc][ãa]o|Mensagem\s+de\s+veto|Vide\b.*)$/i.test(n.nome)) { n.link = n.nome; n.nome = ""; }
      aplicarNome(divisao, n, i + 1, linha);
      if (n.nome) divisao.ultLen = String(linha).trim().length;
      conferirContinua();
      return;
    }
    if (d) {
      const tipo = d[1].toUpperCase()
        .replace("Í", "I").replace("Ç", "C").replace("Ã", "A").replace("-", "");
      const n = leiNomeDaDivisao(d[3]);
      let nome = n.nome;
      let num = d[2].toUpperCase();
      let base = (d[1] + " " + d[2]).replace(/\s+/g, " ").trim();
      /* "TÍTULO V - A": a letra sozinha é o sufixo do número (Título V-A), não o nome */
      if (/^[IVXLCDM]+$/.test(num) && /^[A-Z]$/.test(nome)) {
        num += "-" + nome; base += "-" + nome; nome = "";
      }
      divisao = abrir(tipo, num, base, "", "", i + 1);
      if (n.nome !== nome) n.nome = nome;             /* "TÍTULO V - A": o nome ficou vazio */
      aplicarNome(divisao, n, i + 1, linha);
      divisao.ultLen = String(linha).trim().length;
      aguardaNome = !nome;
      esperaNome = aguardaNome;
      conferirContinua();
      /* a divisão também não é artigo: se o cabeçalho cair dentro do
       * texto do artigo anterior, o bloco seguinte herdaria o artigo
       * errado na hora de contar o progresso */
      atual = null;
      return;
    }
    const dl = linha.match(LEI_RE_DIVISAO_LIVRE);
    if (dl) {
      const base = dl[1].replace(/\s+/g, " ").trim();
      /* "ATO DAS DISPOSIÇÕES CONSTITUCIONAIS TRANSITÓRIAS" (o ADCT) abre um ramo de topo: sem isto o
       * cabeçalho caía DENTRO do último artigo do corpo, e os artigos do ADCT iam parar no último Título */
      divisao = abrir(/^ATO/i.test(base) ? "ATO" : /^PARTE/i.test(base) ? "PARTE" : "DISPOSICOES", "", base, "", "", i + 1);
      aguardaNome = false;
      esperaNome = false;
      atual = null;
      return;
    }

    const fx = leiLerFaixaRevogada(linha);
    if (fx) {
      atual = {
        num: fx.num, numCru: fx.numCru, ordem: leiNumOrdem(fx.num), linha: i + 1,
        corpo: linha.slice(fx.len), linhas: [linha], faixaFim: fx.fim, rotuloFaixa: fx.rotulo,
        div: divisao,
      };
      artigos.push(atual);
      return;
    }
    let a = leiCasarArtigo(linha);
    if (a) {
      /* "Art. 178 - A isenção…": o leitor lê o art. 178 (o "A" é o começo do texto), e não o 178-A */
      const brutoArt = linha.match(LEI_RE_ARTIGO);
      if (brutoArt && leiNumNormal(brutoArt[1]) !== leiNumNormal(a[1])) {
        const idS = "sufixo:" + (i + 1) + ":" + leiNumCruLimpo(brutoArt[1]);
        const recS = !!rec[idS];
        ajustes.push({ id: idS, tipo: "sufixo", linha: i + 1, linhaFim: i + 1, antes: cortaAj(linha, 200),
          de: leiNumCruLimpo(brutoArt[1]), para: leiNumCruLimpo(a[1]), letra: String(brutoArt[1]).slice(-1), recusado: recS });
        if (recS) a = brutoArt;
      } else if (brutoArt && /[-–]\s*[A-Za-z]$/.test(brutoArt[1]) && /\s[-–]|[-–]\s/.test(brutoArt[1])) {
        /* (v19.132.0) MANTEVE a letra espaçada ("Art. 18 - A Para fins…" → 18-A): também é uma escolha
         * do leitor — antes era silenciosa e, quando errada, não havia o que desfazer. Fica à vista
         * igual à outra; recusar aqui é ler SEM a letra ("o A é o começo do texto"). */
        const idS = "sufixo:" + (i + 1) + ":" + leiNumCruLimpo(brutoArt[1]);
        const recS = !!rec[idS];
        const semS = linha.match(LEI_RE_ARTIGO_SEM_SUFIXO);
        ajustes.push({ id: idS, tipo: "sufixo", linha: i + 1, linhaFim: i + 1, antes: cortaAj(linha, 200),
          de: leiNumCruLimpo(brutoArt[1]), para: semS ? leiNumCruLimpo(semS[1]) : "", letra: String(brutoArt[1]).slice(-1),
          manteve: true, recusado: recS });
        if (recS && semS) a = semS;
      }
      const cruBruto = String(a[1]).replace(/\s+/g, "");
      let cruArt = leiNumCruLimpo(a[1]);
      if (cruArt !== cruBruto) {
        const idO = "ordinal:" + (i + 1) + ":" + cruBruto;
        const recO = !!rec[idO];
        ajustes.push({ id: idO, tipo: "ordinal", linha: i + 1, linhaFim: i + 1, antes: cortaAj(linha, 200),
          de: cruBruto, para: cruArt, recusado: recO });
        if (recO) cruArt = cruBruto;
      }
      atual = {
        num: leiNumNormal(a[1]),
        numCru: cruArt,
        ordem: leiNumOrdem(a[1]),
        linha: i + 1,
        corpo: linha.slice(a[0].length),
        linhas: [linha],
        div: divisao,
      };
      artigos.push(atual);
      return;
    }

    /* (19.205.0) o fecho encerra o último artigo: ele e o que vem depois (assinatura, cargo, autoria) ficam fora. SÓ no fim
     * do texto (até 8 linhas depois dele): quando vem um anexo ("Lista de serviços anexa…", a tabela da LC 116), tudo
     * continua no último artigo como antes, para o leitor oferecer separar o anexo. */
    if (atual && ((LEI_RE_FECHO.test(linha) && (fechoRestam[i] <= 8 || fechoAssinDepois(i))) || fechoAssin[i])) atual = null;
    if (atual) {
      atual.linhas.push(linha);
      if (String(linha).trim()) atual.corpo += "\n" + linha;
    } else if (String(linha).trim()) {
      fora.push({ linha: i + 1, texto: linha });       /* não entra em artigo nenhum: fica fora da leitura */
    }
  });

  divisoes.forEach((d) => { d.caminho = (d.pai ? d.pai.caminho : []).concat(d.rotulo); });

  /* as linhas fora da leitura (o preâmbulo, o que vem entre uma divisão e o 1º artigo), em trechos */
  const trechos = [];
  fora.forEach((f) => {
    const u = trechos[trechos.length - 1];
    if (u && f.linha - u.fim <= 3) { u.fim = f.linha; u.linhas.push(f.texto); }
    else trechos.push({ ini: f.linha, fim: f.linha, linhas: [f.texto] });
  });
  trechos.forEach((g) => ajustes.push({ id: "fora:" + g.ini, tipo: "fora", linha: g.ini, linhaFim: g.fim,
    antes: cortaAj(g.linhas.join(" "), 240), n: g.linhas.length, informativo: true, recusado: false }));
  /* o nome final da divisão (o nome pode ter vindo na linha seguinte à da nota) */
  ajustes.forEach((a) => {
    if (!a.divId) return;
    const d = divisoes.filter((x) => x.id === a.divId)[0];
    if (d) a.nome = cortaAj(d.nome, 120);
  });
  cit.blocos.forEach((b) => {
    ajustes.push({ id: b.id, tipo: "citacao", linha: b.linha, linhaFim: b.fim, antes: cortaAj(linhas[b.linha - 1], 200),
      rotulo: b.rotulo, alvo: b.alvo ? b.alvo.curto : "", n: b.n, recusado: !!b.recusado });
  });
  ajustes.sort((x, y) => x.linha - y.linha);
  leiSufixosSemDuvida(ajustes, artigos, linhas);

  return {
    ajustes,
    divisoes,
    artigos: artigos.map((a, i) => ({
      num: a.num,
      numCru: a.numCru,
      ordem: a.ordem,
      indice: i,
      linha: a.linha,
      linhaFim: a.linha + a.linhas.length - 1,
      rotulo: a.rotuloFaixa || "Art. " + a.numCru,
      faixaFim: a.faixaFim || 0,
      ementa: leiEmenta(a.corpo),
      texto: a.linhas.join("\n").replace(/\s+$/, ""),
      corpo: a.corpo.trim(),
      /* consta como revogado/vetado no PRÓPRIO texto ({tipo, fonte}) — só identificação, nada é apagado */
      revogacao: leiRevogacaoDoArtigo(a.linhas),
      dispRevogados: leiContarRevogados(a.linhas),
      divisao: a.div ? a.div.rotulo : "",
      divisaoTipo: a.div ? a.div.tipo : "",
      divisaoId: a.div ? a.div.id : "",
      caminho: a.div ? a.div.caminho : [],
    })),
  };
}

/* Transforma o texto colado numa lista de artigos.
 *
 * Devolve, para cada artigo: o número (cru e normalizado), a ementa, o
 * texto completo com os incisos e parágrafos que vêm abaixo dele, a
 * linha onde começa (para o editor saber onde rolar) e a divisão em que
 * está (`divisao`, o rótulo; `divisaoId` e `caminho`, a hierarquia). Tudo que
 * vem ANTES do primeiro artigo (ementa da lei, preâmbulo, "O PRESIDENTE DA
 * REPÚBLICA…") fica de fora da lista — não é artigo e contaria como um,
 * estragando toda a numeração. */
function leiArtigos(texto, opc) {
  return leiLerLei(texto, opc).artigos;
}

/* As opções de leitura de UMA lei: os ajustes que a pessoa mandou manter no original */
function leiOpcDaLei(l) {
  return { recusados: (l && l.ajustesRecusados) || {} };
}

/* Manter o original (recusar) ou voltar ao ajuste do leitor. Só muda o jeito de LER: o texto guardado não muda. */
function leiAjusteRecusar(idLei, ids, recusar) {
  const l = leiDe(idLei);
  const lista = [].concat(ids || []);
  if (!l || !lista.length) return false;
  const r = Object.assign({}, l.ajustesRecusados || {});
  lista.forEach((id) => { if (recusar) r[id] = true; else delete r[id]; });
  const ok = leiGuardar({ id: idLei, ajustesRecusados: r });
  try {
    reg("LEI", recusar ? "ajuste do leitor recusado (fica o original)" : "ajuste do leitor aceito de novo",
      (l.nome || idLei) + " · " + lista.length + " ajuste(s)" + (lista.length === 1 ? " · " + lista[0] : ""));
  } catch (e) {}
  return !!ok;
}

/* A ÁRVORE DA LEI: cada nó é uma divisão, com os artigos que são DIRETAMENTE dela (índices em
 * `artigos`), os filhos, e o total/primeiro/último artigo do ramo inteiro. Artigos que vêm antes
 * de qualquer divisão ficam num nó virtual "(sem divisão)". */
function leiEstruturaLei(texto, opc) {
  const lei = leiLerLei(texto, opc);
  const nos = {};
  const raiz = [];
  const vazio = (d) => ({ id: d.id, tipo: d.tipo, nivel: d.nivel, num: d.num, nome: d.nome, nota: d.nota,
    rotulo: d.rotulo, caminho: d.caminho, linha: d.linha, pai: d.pai ? d.pai.id : "",
    filhos: [], artigos: [], virtual: false, de: -1, ate: -1, total: 0 });
  lei.divisoes.forEach((d) => {
    const n = vazio(d);
    nos[n.id] = n;
    (d.pai ? nos[d.pai.id].filhos : raiz).push(n);
  });
  let semDivisao = null;
  lei.artigos.forEach((a, i) => {
    let n = a.divisaoId ? nos[a.divisaoId] : null;
    if (!n) {
      if (!semDivisao) {
        semDivisao = vazio({ id: "", tipo: "", nivel: 0, num: "", nome: "", nota: "", rotulo: "(sem divisão)",
          caminho: [], linha: 0, pai: null });
        semDivisao.virtual = true;
      }
      n = semDivisao;
    }
    n.artigos.push(i);
  });
  if (semDivisao) raiz.unshift(semDivisao);
  const fechar = (n) => {
    let de = n.artigos.length ? n.artigos[0] : -1;
    let ate = n.artigos.length ? n.artigos[n.artigos.length - 1] : -1;
    let total = n.artigos.length;
    n.filhos.forEach((f) => {
      fechar(f);
      if (!f.total) return;
      if (de < 0 || f.de < de) de = f.de;
      if (f.ate > ate) ate = f.ate;
      total += f.total;
    });
    n.de = de; n.ate = ate; n.total = total;
  };
  raiz.forEach(fechar);
  return { raiz, nos, artigos: lei.artigos, semDivisao, ajustes: lei.ajustes };
}

function leiArtigo(texto, num) {
  const alvo = leiNumNormal(num);
  const todos = leiArtigos(texto);
  /* um artigo dentro de um grupo revogado ("Arts. 12 a 15") também existe */
  return todos.filter((a) => a.num === alvo)[0]
    || todos.filter((a) => a.faixaFim && /^\d+$/.test(alvo)
      && Number(alvo) >= Math.floor(a.ordem / 100) && Number(alvo) <= a.faixaFim)[0]
    || null;
}

/* =====================================================================
 * ARTIGOS REPETIDOS NO TEXTO COLADO
 *
 * O CASO REAL. O Código Tributário de Caruaru, copiado do PDF, traz o
 * "Art. 3º" antigo (TACHADO no PDF) e o "Art. 3º" novo, com "(Redação
 * dada pela Lei Complementar nº 018…)". O tachado se perde ao copiar como
 * texto, e o leitor guardava os dois sem aviso — com o "ir ao art. 3º" e a
 * prévia de citação caindo no PRIMEIRO, justamente o substituído. E a
 * atualização de versão comparava por número com a ÚLTIMA ocorrência
 * ganhando em silêncio.
 *
 * O QUE ISTO FAZ: acha os números repetidos que parecem DEFEITO, lê os
 * sinais de vigência de cada ocorrência e SUGERE qual fica. Nunca decide:
 * quem decide é quem cola (a tela mostra a lista e pede confirmação).
 *
 * O QUE NÃO É DEFEITO. A Constituição repete número entre o corpo e o ADCT
 * de propósito, e uma lei com anexos pode recomeçar a numeração. Por isso
 * só entram os repetidos LADO A LADO (posições consecutivas): o artigo
 * antigo e o novo saem colados um no outro; corpo e ADCT ficam a
 * centenas de artigos de distância. (Uma primeira versão também aceitava
 * "mesma divisão", e apontava o art. 5º do ADCT como repetido do corpo:
 * o cabeçalho do ADCT não é uma divisão reconhecida, então os artigos dele
 * herdam a divisão do corpo.)
 * ===================================================================== */
const LEI_RE_SINAL_REDACAO =
  /\(\s*(?:reda[çc][ãa]o\s+dada|nova\s+reda[çc][ãa]o|com\s+a\s+reda[çc][ãa]o)\s+([^)]*)\)/i;
const LEI_RE_SINAL_REVOGADO = /\(\s*revogad[oa]\b[^)]*\)|\brevogad[oa]\s+pel[ao]\b/i;
const LEI_RE_SINAL_VETADO = /\(\s*vetad[oa]\b[^)]*\)/i;
const LEI_RE_SINAL_INCLUIDO = /\(\s*inclu[íi]d[oa]\s+pel[ao]\b[^)]*\)/i;

/* =====================================================================
 * O QUE O PRÓPRIO TEXTO DIZ QUE ESTÁ REVOGADO, VETADO OU SUPRIMIDO
 *
 * O texto consolidado deixa a marca no lugar do dispositivo: "§ 8º (Revogado).  (Redação dada pela LC 227)",
 * "III - (VETADO);", "Art. 217. (Revogado pela Lei Complementar nº 227, de 2026)", "ANEXO XIV" seguido de
 * "(Revogado pela …)". A LC 214 traz 34 revogados e 31 vetados. O app guardava e mostrava tudo isso como
 * texto comum: um anexo revogado entrava na lei como qualquer anexo, e o artigo revogado como um artigo a estudar.
 *
 * SÓ CONTA A LINHA QUE É SÓ ISSO: o número do dispositivo, a marca entre parênteses e, no máximo, notas
 * editoriais ("Redação dada…", "Produção de efeitos"). "Fica revogado o art. 5º" (ordem de uma lei alteradora),
 * "(Revogado) e depois texto que voltou a valer" e um § com texto e uma nota de redação NÃO são revogados.
 * Nada é apagado nem movido: é só identificação.
 * (19.351.0) A faixa aceita o ponto depois do primeiro número, como no Planalto: "Arts. 112. a 115. (Revogados…)".
 * ===================================================================== */
const LEI_ENUM_REVOG = "(?:Art(?:igos?|s?\\.?)\\s*\\d{1,4}\\s*[ºo°ª]?(?:\\s*-\\s*[A-Z])?(?:-[A-Z])?(?:\\.?\\s*(?:a|ao|e)\\s*(?:Art\\.?\\s*)?\\d{1,4}\\s*[ºo°ª]?(?:-[A-Z]){0,2})?"
  + "|§+\\s*\\d{1,3}\\s*[ºo°ª]?(?:\\s*-\\s*[A-Z])?(?:\\s*(?:a|ao|e)\\s*§?\\s*\\d{1,3}\\s*[ºo°ª]?)?"
  + "|Par[áa]grafo\\s+[úu]nico|[IVXLCDM]{1,8}(?:\\s*-\\s*[A-Z])?(?=\\s*[-–—])(?:\\s*(?:a|ao)\\s*[IVXLCDM]{1,8})?"
  + "|[a-z]\\)|\\d{1,3}\\s*[.)]|ANEXO\\s+[IVXLCDM]+)";
const LEI_NOTA_REVOG = "((?:[Rr]evogad|REVOGAD|[Vv]etad|VETAD|[Ss]uprimid|SUPRIMID)[oaOA]s?)\\b([^)]*)\\)\\s*(.*)$";
const LEI_RE_REVOG_LINHA = new RegExp("^[\\s>*]*" + LEI_ENUM_REVOG + "\\s*[.\\-–—:]*\\s*\\(\\s*" + LEI_NOTA_REVOG);
const LEI_RE_REVOG_BARE = new RegExp("^\\s*\\(\\s*" + LEI_NOTA_REVOG);
const LEI_RE_EDITORIAL = /^\s*(?:Produ[çc][ãa]o\s+de\s+efeitos?|Vig[êe]ncia|Regulamento|\(\s*(?:Reda[çc][ãa]o\s+dada|Vide|Inclu[íi]d)[^)]*\))\s*[.;]?\s*$/i;

/* a fonte: "pela Lei Complementar nº 227, de 2026" na própria marca, ou na nota de redação que vem depois */
function leiFonteDaRevogacao(nota, cauda) {
  let f = String(nota || "").replace(/^\s*(?:pel[ao]s?|por)\s+/i, "").replace(/[\s.;,]+$/, "").trim();
  if (!f) {
    const m = String(cauda || "").match(/\(\s*(?:Reda[çc][ãa]o\s+dada|Inclu[íi]d[oa]|Revogad[oa]|Vetad[oa])\s+(?:pel[ao]s?|por)\s+([^)]*)\)/i);
    if (m) f = m[1].trim();
  }
  return f;
}

function leiRevogacaoDeMatch(m) {
  if (!m) return null;
  const cauda = m[3];
  const resto = cauda.replace(/\([^)]*\)/g, "").replace(/\b(?:Produ[çc][ãa]o\s+de\s+efeitos?|Vig[êe]ncia|Regulamento|Vide)\b/gi, "").replace(/[\s.;:,\-–—]+/g, "");
  if (resto) return null;
  const k = m[1].toLowerCase();
  return { tipo: /^vet/.test(k) ? "vetado" : /^supr/.test(k) ? "suprimido" : "revogado", fonte: leiFonteDaRevogacao(m[2], cauda) };
}

/* uma linha que é SÓ a marca de um dispositivo (com o número dele à frente) → { tipo, fonte }, ou null */
const LEI_RE_REVOG_RAPIDO = /evogad|EVOGAD|etad|ETAD|uprimid|UPRIMID/;
function leiRevogacaoDaLinha(linha) {
  if (!LEI_RE_REVOG_RAPIDO.test(String(linha == null ? "" : linha))) return null;
  const s = String(linha == null ? "" : linha).replace(/\s+/g, " ").trim();
  return s ? leiRevogacaoDeMatch(s.match(LEI_RE_REVOG_LINHA)) : null;
}

/* o artigo consta como revogado/vetado: pela camada de alteração (revogado) OU pelo próprio texto (revogacao) */
function leiArtigoRevogado(a) { return !!(a && (a.revogado || a.revogacao)); }

/* quantos dispositivos DENTRO do artigo (§, inciso, alínea) constam como revogados — o cabeçalho não conta */
function leiContarRevogados(linhas) {
  let n = 0;
  for (let k = 1; k < (linhas || []).length; k++) if (leiRevogacaoDaLinha(linhas[k])) n++;
  return n;
}

/* o texto sem as linhas que são SÓ a marca de revogado/vetado (a primeira linha, o cabeçalho, fica sempre) →
 * { texto, n }. Para o que vai virar cartão: lacuna de "§ 8º (Revogado)" é estudar o que não vale. */
function leiSemDispositivosRevogados(texto) {
  let n = 0;
  const saida = String(texto == null ? "" : texto).split("\n").filter((ln, i) => {
    if (i > 0 && leiRevogacaoDaLinha(ln)) { n++; return false; }
    return true;
  }).join("\n");
  return { texto: saida, n };
}

/* o ARTIGO inteiro consta como revogado: o cabeçalho é a marca, e o resto são só outras marcas ou notas editoriais */
function leiRevogacaoDoArtigo(linhas) {
  if (!linhas || !linhas.length) return null;
  const r0 = leiRevogacaoDaLinha(linhas[0]);
  if (!r0) return null;
  for (let k = 1; k < linhas.length; k++) {
    const s = String(linhas[k] == null ? "" : linhas[k]).replace(/\s+/g, " ").trim();
    if (!s) continue;
    if (leiRevogacaoDaLinha(s) || LEI_RE_EDITORIAL.test(s) || leiRevogacaoDeMatch(s.match(LEI_RE_REVOG_BARE))) continue;
    return null;
  }
  return r0;
}

/* o ANEXO inteiro consta como revogado: o título (com a marca, ou só ele) e, no máximo, uma linha de subtítulo em
 * maiúsculas; o resto, só a marca e notas editoriais. Tabela ou texto no corpo → NÃO é revogado. */
function leiRevogacaoDoAnexo(linhas) {
  const L = (linhas || []).map((x) => String(x == null ? "" : x).replace(/\s+/g, " ").trim()).filter(Boolean);
  if (!L.length) return null;
  let achada = leiRevogacaoDaLinha(L[0]);
  let subtitulos = 0;
  for (let k = 1; k < L.length; k++) {
    const b = leiRevogacaoDeMatch(L[k].match(LEI_RE_REVOG_BARE));
    if (b) { if (!achada || (!achada.fonte && b.fonte)) achada = b; continue; }
    if (LEI_RE_EDITORIAL.test(L[k])) continue;
    if (!subtitulos && L[k].length <= 110 && L[k] === L[k].toUpperCase() && /[A-ZÀ-Ú]{3}/.test(L[k])) { subtitulos++; continue; }
    return null;
  }
  return achada;
}

/* O que o TEXTO de uma ocorrência diz sobre a própria vigência. */
function leiSinaisDoArtigo(a) {
  const corpo = String((a && a.corpo) || "");
  const red = corpo.match(LEI_RE_SINAL_REDACAO);
  if (red) {
    /* "pela Lei Complementar nº 018, de 09 de outubro de 2009" */
    return { tipo: "redacao", fonte: String(red[1]).replace(/^\s*pel[ao]s?\s+/i, "").trim() };
  }
  if (/\(\s*renumerad[oa]\b[^)]*\)/i.test(corpo)) return { tipo: "renumerado", fonte: "" };
  if (LEI_RE_SINAL_REVOGADO.test(corpo)) return { tipo: "revogado", fonte: "" };
  if (LEI_RE_SINAL_VETADO.test(corpo)) return { tipo: "vetado", fonte: "" };
  if (String(corpo).replace(/\([^)]*\)/g, "").replace(/\s+/g, "").length < 6) {
    return { tipo: "vazio", fonte: "" };
  }
  if (LEI_RE_SINAL_INCLUIDO.test(corpo)) return { tipo: "incluido", fonte: "" };
  /* (19.82.0) ANUNCIA ITENS QUE NÃO VÊM. "§ 1º … nos seguintes prazos:" e nada depois: os incisos dessa versão estavam
   * riscados na fonte (LRF, art. 51, no site do Planalto: o tachado pegou os incisos e deixou a cabeça do parágrafo) e
   * a limpeza os tirou. Um texto que termina em dois-pontos sem a lista é a redação antiga, cortada. */
  if (/:\s*$/.test(String(corpo).replace(/\([^)]*\)\s*$/g, "").trim())) return { tipo: "incompleto", fonte: "" };
  return { tipo: "", fonte: "" };
}

/* pontos de EVIDÊNCIA (o texto diz) — a posição entra à parte, só para
 * desempatar, e nunca vira "confiança" */
function leiPontosDeSinal(tipo) {
  return ({ redacao: 4, renumerado: 4, incluido: 1, revogado: -6, vetado: -6, vazio: -3, incompleto: -3 })[tipo] || 0;
}

function leiNormalizaTexto(s) {
  return String(s || "").replace(/\s+/g, " ").trim().toLowerCase();
}

/* Devolve os grupos de números repetidos SUSPEITOS:
 *   [{ num, numCru, rotulo, candidatos:[{ indice, linha, linhaFim, texto, corpo, pos, sinais }],
 *      sugerido: <indice global do artigo sugerido>, confianca: "forte"|"fraca",
 *      motivo: "redacao"|"revogado"|"vetado"|"vazio"|"identico"|"posicao", fonte }] */
function leiDuplicados(texto, ignorar, opc) {
  const arts = leiArtigos(texto, opc);
  /* os números que a pessoa JÁ CONFERIU e mandou manter (a lei repete de
   * verdade) não voltam a ser apontados */
  const conferidos = {};
  (ignorar || []).forEach((n) => { conferidos[leiNumNormal(n)] = true; });
  const porNum = {};
  arts.forEach((a) => { (porNum[a.num] = porNum[a.num] || []).push(a); });
  const grupos = [];
  Object.keys(porNum).forEach((num) => {
    const L = porNum[num];
    if (L.length < 2 || conferidos[num]) return;
    const suspeito = L.some((a, i) => i > 0 && a.indice === L[i - 1].indice + 1);
    if (!suspeito) return;
    const cands = L.map((a, k) => ({
      indice: a.indice, linha: a.linha, linhaFim: a.linhaFim, texto: a.texto,
      corpo: a.corpo, pos: k, sinais: leiSinaisDoArtigo(a),
    }));

    const sug = leiSugerirEntre(cands);
    grupos.push({
      num, numCru: L[0].numCru, rotulo: L[0].rotulo, candidatos: cands,
      sugerido: sug.melhor.indice, confianca: sug.confianca, motivo: sug.motivo, fonte: sug.fonte,
      ordem: leiNumOrdem(num) * 100000,
    });
  });
  /* + o mesmo rótulo de parágrafo duas vezes no MESMO artigo */
  leiRepetidosNoArtigo(texto, ignorar, opc).forEach((g) => grupos.push(g));
  leiSequenciaRepetida(grupos);
  leiSugerirCompilada(grupos);
  return grupos.sort((x, y) => x.ordem - y.ordem);
}

/* (v19.27.0) UMA SEQUÊNCIA INTEIRA REPETIDA no mesmo artigo — §1º…§5º e, depois, §1º…§5º de novo — não é redação
 * antiga × nova: é OUTRO ARTIGO cujo cabeçalho o leitor não viu (LC 15/2009: "210-A." sem o "Art."; os §§ do 210-A
 * caíram no 210, e a nota "(Redação dada…)" dos §§ do 210 fazia a tela sugerir apagar os do 210-A). Com 3 ou mais
 * repetições no mesmo artigo e a segunda leva toda DEPOIS da primeira, nenhuma sugestão de apagar: as duas ficam. */
function leiSequenciaRepetida(grupos) {
  const porArt = {};
  (grupos || []).forEach((g) => { if (g.intra && g.candidatos.length === 2) { const k = String(g.num).split("#")[0]; (porArt[k] = porArt[k] || []).push(g); } });
  let n = 0;
  Object.keys(porArt).forEach((num) => {
    const G = porArt[num];
    if (G.length < 3) return;
    const fimPrimeira = Math.max.apply(null, G.map((g) => g.candidatos[0].linha));
    const iniSegunda = Math.min.apply(null, G.map((g) => g.candidatos[1].linha));
    if (fimPrimeira >= iniSegunda) return;
    G.forEach((g) => { g.confianca = "fraca"; g.motivo = "sequencia"; g.fonte = ""; g.sugerido = g.candidatos[g.candidatos.length - 1].indice; n++; });
  });
  return n;
}

/* (v19.1.0) LEI COMPILADA. Um texto compilado traz a redação antiga e a nova uma depois da outra; quando o risco do
 * tachado se perdeu (PDF, cópia), cada artigo alterado vira um "repetido". Muitos trazem "(Redação dada…)" e já têm
 * sugestão segura; os que perderam a nota pediam escolha um a um (LC 15/2009 de Caruaru: dezenas). Se o texto É
 * compilado — 5 ou mais grupos resolvidos pela nota de redação —, o artigo inteiro repetido, sem indício, de texto
 * PARECIDO (é o mesmo artigo reescrito) ganha a sugestão "a última redação", marcada como PROVÁVEL ("media"): vem
 * escolhida, mas a tela pede para conferir. Texto diferente (outro artigo com o mesmo número) continua para decidir. */
function leiPalavrasDoArtigo(s) {
  const out = {};
  String(s || "").toLowerCase().replace(/^\s*art(?:\.|igo)?\s*\S+/, "").split(/[^a-z0-9à-ú]+/i)
    .forEach((w) => { if (w.length >= 3) out[w] = 1; });
  return out;
}
function leiSemelhancaDeTexto(a, b) {
  const A = leiPalavrasDoArtigo(a), B = leiPalavrasDoArtigo(b);
  const ka = Object.keys(A), kb = Object.keys(B);
  if (!ka.length || !kb.length) return 0;
  /* quanto do texto MENOR está no maior: a redação nova costuma AMPLIAR a antiga ("Sujeito ativo … é o Município"
   * × "… é o Município, ou aqueles definidos pela legislação…"), e uma medida simétrica a dava por diferente */
  const inter = ka.filter((w) => B[w]).length;
  return inter / Math.min(ka.length, kb.length);
}
function leiSugerirCompilada(grupos) {
  const porNota = (grupos || []).filter((g) => !g.intra && g.confianca === "forte" && g.motivo === "redacao").length;
  if (porNota < 5) return 0;
  let n = 0;
  grupos.forEach((g) => {
    if (g.intra || g.confianca !== "fraca" || g.motivo !== "posicao") return;
    const c = g.candidatos;
    const ult = c[c.length - 1];
    if (!c.slice(0, -1).every((x) => leiSemelhancaDeTexto(x.texto, ult.texto) >= 0.6)) return;
    g.sugerido = ult.indice; g.confianca = "media"; g.motivo = "compilada"; g.fonte = "";
    n++;
  });
  return n;
}

/* SUGESTÃO. Primeiro o que o TEXTO diz; a posição só desempata. */
function leiSugerirEntre(cands) {
  let motivo = "posicao", confianca = "fraca", fonte = "";
  let melhor = cands[cands.length - 1];
  const ev = cands.map((c) => leiPontosDeSinal(c.sinais.tipo));
  const maior = Math.max.apply(null, ev);
  const segundo = ev.slice().sort((x, y) => y - x)[1];
  if (maior - segundo >= 3) {
    const i = ev.indexOf(maior);
    melhor = cands[i];
    confianca = "forte";
    motivo = melhor.sinais.tipo === "redacao" ? "redacao"
      : melhor.sinais.tipo === "renumerado" ? "renumerado"
      : (cands.some((c) => c.sinais.tipo === "revogado") ? "revogado"
        : (cands.some((c) => c.sinais.tipo === "vetado") ? "vetado"
          : (cands.some((c) => c.sinais.tipo === "incompleto") ? "incompleto" : "vazio")));
    fonte = melhor.sinais.fonte || "";
  } else if (cands.every((c) => leiNormalizaTexto(c.texto) === leiNormalizaTexto(cands[0].texto))) {
    melhor = cands[0];
    confianca = "forte";
    motivo = "identico";
  }
  return { melhor, confianca, motivo, fonte };
}

/* As palavras de A que NÃO existem em B — o que muda de uma redação para a
 * outra, para a tela poder destacar. Comparação sem caixa e sem pontuação
 * das pontas; devolve [{ t, dif }] na ordem original de A. */
function leiPalavrasDiferentes(a, b) {
  const limpa = (w) => String(w).toLowerCase().replace(/^[^a-z0-9à-ú]+|[^a-z0-9à-ú]+$/gi, "");
  const contagem = {};
  String(b || "").split(/\s+/).forEach((w) => {
    const k = limpa(w);
    if (k) contagem[k] = (contagem[k] || 0) + 1;
  });
  return String(a || "").split(/\s+/).filter(Boolean).map((w) => {
    const k = limpa(w);
    if (k && contagem[k] > 0) { contagem[k]--; return { t: w, dif: false }; }
    return { t: w, dif: !!k };
  });
}

/* Aplica as ESCOLHAS de quem colou. decisoes = { [num]: { manter, original } }
 *   manter   — o "indice" do artigo que fica, ou "todas" (a lei repete de verdade);
 *   original — guardar a redação substituída como texto-base e a escolhida
 *              como ALTERAÇÃO (o leitor mostra "alterado por …" e "ver a
 *              redação original"). Só vale para grupos de duas ocorrências
 *              em que a escolhida traz "Redação dada pela…" e a outra não.
 * Devolve { texto, alteracoes, resumo }. NÃO grava nada. */
function leiAplicarDuplicados(texto, grupos, decisoes) {
  const linhas = String(texto || "").split("\n");
  const fora = {};
  const alteracoes = {};
  const resumo = [];
  (grupos || []).forEach((g) => {
    const d = (decisoes || {})[g.num];
    if (!d || d.manter === "todas" || d.manter === undefined) {
      /* auto: o app manteve tudo SOZINHO (nada foi apagado e a pessoa não disse que a lei repete de verdade) */
      resumo.push({ num: g.num, acao: "todas", auto: !!(d && d.auto) });
      return;
    }
    const escolhido = g.candidatos.filter((c) => c.indice === d.manter)[0];
    if (!escolhido) { resumo.push({ num: g.num, acao: "todas" }); return; }
    const outros = g.candidatos.filter((c) => c !== escolhido);
    const comoAlteracao = !!d.original && !g.intra && outros.length === 1
      && escolhido.sinais.tipo === "redacao" && outros[0].sinais.tipo !== "redacao";
    const tirar = comoAlteracao ? [escolhido] : outros;
    tirar.forEach((c) => { for (let n = c.linha; n <= c.linhaFim; n++) fora[n] = true; });
    if (comoAlteracao) {
      alteracoes[g.num] = { texto: escolhido.texto, fonteAlteracao: escolhido.sinais.fonte || "",
        data: leisHojeISO(), revogado: false };
      resumo.push({ num: g.num, acao: "alteracao", fonte: escolhido.sinais.fonte || "" });
    } else {
      resumo.push({ num: g.num, acao: "manter", indice: escolhido.indice });
    }
  });
  const final = linhas.filter((_, i) => !fora[i + 1]).join("\n").replace(/\n{3,}/g, "\n\n");
  return { texto: final, alteracoes, resumo };
}

/* =====================================================================
 * TEXTO COLADO NUMA LINHA SÓ
 *
 * O leitor reconhece "Art." só no COMEÇO de uma linha. Um texto que chegou
 * sem quebras (colado de um chat, de um site que achata o parágrafo, de um
 * PDF em que cada artigo virou uma linha só) dava ZERO artigos — e a lei
 * inteira virava um bloco de texto em que nada funciona.
 *
 * O QUE ISTO FAZ: procura cabeçalhos de artigo escritos DEPOIS de outro
 * texto ("… nos termos da lei. Art. 3º O Código …") e propõe uma quebra de
 * linha antes de cada um. Só propõe: quem cola vê quais artigos foram
 * encontrados e confirma (lei-ui.js). É uma inserção de "\n" — nenhum
 * caractere é perdido.
 *
 * O QUE NÃO SE TOMA POR CABEÇALHO (uma remissão não é um artigo novo):
 *  · "Art." sem estar depois de ponto final, dois-pontos, ponto e vírgula,
 *    parêntese ou de um TÍTULO EM MAIÚSCULAS ("DAS DISPOSIÇÕES PRELIMINARES
 *    Art. 1º"): "nos termos do art. 5º" tem uma palavra comum antes;
 *  · "art." em minúscula;
 *  · número que fura a SEQUÊNCIA: menor que o anterior, ou que salta mais
 *    de 50 artigos. "…; Art. 2º do Decreto…" dentro do art. 7º é remissão.
 *
 * PARA LER MELHOR, e só depois de achar os artigos, também quebra antes de
 * "§ n", "Parágrafo único" e dos incisos romanos ("I - …") que vêm depois
 * de ponto final, dois-pontos ou ponto e vírgula. NÃO quebra antes de
 * LIVRO/TÍTULO/CAPÍTULO: numa lista ("LIVRO I - Estabelece…") isso
 * viraria uma divisão da lei.
 * ===================================================================== */
/* (v18.64.0) O SUFIXO DO NÚMERO: "Art. 433-A" (colado) ou "Art. 366 – A." (letra seguida de ponto/travessão) é
 * o art. 433-A; em "Art. 356 - A licença…" o "A" é a primeira palavra do artigo. Antes, o número perdia o sufixo
 * (433-A, 433-B… viravam todos "433", "repetido 19×" no CTM) e o rótulo ganhava um "- A" que não existia. */
const LEI_RE_ART_EMBUTIDO =
  /(^|\n|[.:;)!?]["”')]*[ \t]+|[A-ZÀ-Ú]{3,}[ \t]+)(Art(?:\.|igo)[ \t]*(\d{1,4})(?:[ \t]*[ºo°ª])?(?:[-–]([A-Z](?:[-–][A-Z])?)|[ \t]*[-–][ \t]*([A-Z])(?=[ \t]*[.\-–—]))?)(?=[\s.\-–—)])/g;
/* cabeçalho "Art. N" em QUALQUER lugar (depois de espaço, aspas ou parêntese), com os mesmos grupos: usado só onde
 * a sequência dá o contexto — o artigo grudado (2ª passada), o "Art. N" dentro de um artigo e o "separar aqui" */
const LEI_RE_CAB_LIVRE = /(^|[\s(“"'])(Art(?:\.|igo)[ \t]*(\d{1,4})(?:[ \t]*[ºo°ª])?(?:[-–]([A-Z](?:[-–][A-Z])?)|[ \t]*[-–][ \t]*([A-Z])(?=[ \t]*[.\-–—]))?)(?=[\s.\-–—)])/g;
/* o número com o sufixo, a partir dos grupos 3 (algarismos), 4 e 5 (letra colada ou separada) */
function leiSepNumDe(m) { const suf = m[4] || m[5]; return leiNumNormal(m[3] + (suf ? "-" + suf : "")); }

/* (v18.64.0) opc.pular: as posições ("ini" de cada artigo achado) em que a pessoa disse "não é artigo novo —
 * junta ao anterior" na conferência. A quebra ali não entra; o resto fica igual. Cada artigo volta também como
 * PEÇA (partes: num, rótulo, ini e o texto já arrumado), para a conferência mostrar um por um. */
/* =====================================================================
 * O RODAPÉ DE PÁGINA NO TEXTO ACHATADO (v18.64.0)
 *
 * O PDF do CTM de Caruaru repete em cada uma das 296 páginas "Prefeitura de
 * Caruaru - Praça Sen. Teotônio Vilela, S/N°, Centro, Caruaru/Pernambuco -
 * CEP 55.004-901" seguido do número da página. Colado numa linha só, ele
 * ficava grudado no meio dos artigos, e a limpeza do PDF (que reconhece
 * cabeçalho por LINHA repetida) não o via. Aqui: o trecho de 40+ caracteres
 * que se repete muitas vezes E vem seguido de números de página em sequência
 * (1, 2, 3…) — a frase "(Redação dada pela…)" também se repete, mas sem
 * número de página atrás. Cada ocorrência ganha linha própria, e o número da
 * página outra; a limpeza seguinte oferece tirar os dois. Só quebras de linha.
 * ===================================================================== */
const LEI_SEP_RODAPE_MIN = 8;
function leiSepRodape(texto) {
  const src = String(texto || "");
  if (src.length < 20000 || (src.match(/\n/g) || []).length > src.length / 300) return null;
  const conta = new Map();
  const reIni = /(?:^|\s)(?=\S)/g;
  let m;
  while ((m = reIni.exec(src)) !== null) {
    const p = m.index + m[0].length;
    const k = src.substr(p, 40);
    if (k.length === 40) conta.set(k, (conta.get(k) || 0) + 1);
    if (reIni.lastIndex === m.index) reIni.lastIndex++;
  }
  /* frase repetida da própria lei ("Redação dada pela…") também aparece muito: examina várias, sem repetir trecho
   * que já cabia numa frase testada */
  const cands = [...conta.entries()].filter(([k, n]) => n >= LEI_SEP_RODAPE_MIN && !/\bArt(?:\.|igo)\s*\d/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 300);
  const testadas = [];
  for (const [k] of cands) {
    if (testadas.some((f) => f.indexOf(k) >= 0)) continue;
    const occ = [];
    for (let i = src.indexOf(k); i >= 0; i = src.indexOf(k, i + k.length)) occ.push(i);
    if (occ.length < LEI_SEP_RODAPE_MIN) continue;
    /* estende para a direita enquanto todas as ocorrências seguem iguais — para sozinho no número da página, que
     * muda de uma para outra (o rodapé pode ter algarismos: "CEP 55.004-901") */
    let len = k.length;
    while (len < 300 && occ.every((o) => src.charAt(o + len) === src.charAt(occ[0] + len))) len++;
    const frase = src.substr(occ[0], len).replace(/\s+$/, "");
    testadas.push(frase);
    if (frase.length < 30) continue;
    /* o número da página logo depois, em sequência na maioria das ocorrências */
    const nums = occ.map((o) => { const g = src.slice(o + frase.length, o + frase.length + 8).match(/^\s*(\d{1,4})(?=\s|$)/); return g ? Number(g[1]) : null; });
    let seq = 0;
    for (let i = 1; i < nums.length; i++) if (nums[i] != null && nums[i - 1] != null && nums[i] === nums[i - 1] + 1) seq++;
    if (seq < (occ.length - 1) * 0.6) continue;
    /* uma linha para o rodapé, outra para o número da página */
    let saida = "", ult = 0;
    occ.forEach((o, i) => {
      saida += src.slice(ult, o).replace(/[ \t]+$/, "");
      if (saida && !/\n$/.test(saida)) saida += "\n";
      saida += frase;
      let fim = o + frase.length;
      const g = src.slice(fim, fim + 8).match(/^[ \t]*(\d{1,4})(?=\s|$)/);
      if (nums[i] != null && g) { saida += "\n" + g[1]; fim += g[0].length; }
      saida += "\n";
      ult = fim;
      while (ult < src.length && /[ \t]/.test(src.charAt(ult))) ult++;
    });
    saida += src.slice(ult);
    return { texto: saida, frase, n: occ.length };
  }
  return null;
}

function leiSepararColagem(texto, opc) {
  /* (v18.64.0) o rodapé de página repetido vai para linha própria antes de tudo (leiSepRodape) */
  const rod = leiSepRodape(texto);
  const src = rod ? rod.texto : String(texto || "");
  const pular = (opc && opc.pular) || null;
  const cands = [];
  let m;
  const re = new RegExp(LEI_RE_ART_EMBUTIDO.source, "g");
  let anterior = null;
  while ((m = re.exec(src)) !== null) {
    const ord = leiNumOrdem(leiSepNumDe(m));
    const dentroDaSequencia = anterior === null
      || (ord >= anterior && ord - anterior <= 5000);
    if (!dentroDaSequencia) continue;            /* remissão, não cabeçalho */
    anterior = ord;
    const ini = m.index + m[1].length;           /* onde começa o "Art" */
    cands.push({
      ini, ws: m.index + m[1].replace(/[ \t]+$/, "").length,
      rotulo: m[2].replace(/\s+/g, " ").replace(/^Artigo/, "Art."),
      num: leiSepNumDe(m),
    });
  }
  /* (v18.64.0) 2ª PASSADA — O ARTIGO GRUDADO DEPOIS DE UM TÍTULO. O CTN achatado numa linha só dava 170 de
   * ~220 artigos: "…supletiva ou regulamentar. LIVRO PRIMEIRO … TÍTULO I Disposição Geral Art. 2º O sistema…" —
   * antes do "Art. 2º" há uma palavra comum ("Geral"), e a 1ª passada (que exige ponto final ou MAIÚSCULAS antes)
   * o tomava por remissão. No PDF do CTM de Caruaru, o mesmo com o rodapé da página: "…CEP 55.004-901 39 Art.
   * 144-A. Salvo…". Entre dois artigos vizinhos, procura no meio do primeiro um número que caiba ENTRE os dois
   * (o 2º que falta entre o 1º e o 3º; o 144-A entre o 144 e o 145), com "Art" maiúsculo e na ordem: quem cita
   * usa "art." minúsculo, e o número tem de ser o próximo da sequência. O achado vem marcado ("resgatado"). */
  const RE_GRUDADO = LEI_RE_CAB_LIVRE;
  const extras = [];
  for (let k = 0; k + 1 < cands.length; k++) {
    const a = cands[k], b = cands[k + 1];
    const ordB = leiNumOrdem(b.num);
    let ult = leiNumOrdem(a.num);
    if (ordB - ult <= 1) continue;
    const re2 = new RegExp(RE_GRUDADO.source, "g");
    re2.lastIndex = a.ini + 3;
    let g;
    while ((g = re2.exec(src)) !== null && g.index < b.ws) {
      const num = leiSepNumDe(g);
      const ord = leiNumOrdem(num);
      if (!(ord > ult && ord < ordB && Math.floor(ord / 100) - Math.floor(ult / 100) <= 1)) continue;
      ult = ord;
      extras.push({ ini: g.index + g[1].length, ws: g.index, rotulo: g[2].replace(/\s+/g, " ").replace(/^Artigo/, "Art."),
        num, resgatado: true });
    }
  }
  if (extras.length) { cands.push(...extras); cands.sort((x, y) => x.ini - y.ini); }

  /* (v18.64.0) "SEPARAR AQUI": cabeçalho "Art. N" no meio de um artigo que a pessoa mandou separar na conferência
   * (opc.forcar = posições). A quebra entra antes dele, como em qualquer outro artigo. */
  const forcar = (opc && opc.forcar) || null;
  if (forcar && forcar.size) {
    const jaTem = new Set(cands.map((c) => c.ini));
    forcar.forEach((pos) => {
      if (jaTem.has(pos)) return;
      const re3 = new RegExp(LEI_RE_CAB_LIVRE.source, "g");
      re3.lastIndex = Math.max(0, pos - 2);
      const g = re3.exec(src);
      if (!g || g.index + g[1].length !== pos) return;
      let ws = pos;
      while (ws > 0 && /[ \t]/.test(src.charAt(ws - 1))) ws--;
      cands.push({ ini: pos, ws, rotulo: g[2].replace(/\s+/g, " ").replace(/^Artigo/, "Art."), num: leiSepNumDe(g), forcado: true });
    });
    cands.sort((x, y) => x.ini - y.ini);
  }

  const linhaArtigos = leiArtigos(src).length;
  const vazio = { aplicavel: false, texto: src, artigos: [], quebras: 0, partes: [] };
  const todos = cands.length;
  const usados = pular ? cands.filter((c) => !pular.has(c.ini)) : cands;
  if (todos < 2 || todos <= linhaArtigos) return vazio;

  /* 2) legibilidade dentro do artigo (peça a peça: a quebra entre peças nunca casa com estas trocas) */
  const arrumar = (s) => s
    .replace(/([.:;)])[ \t]+(§[ \t]*\d{1,3}[ \t]*[ºo°]?|Par[áa]grafo[ \t]+[úu]nico)/g, "$1\n$2")
    .replace(/([:;.])[ \t]+([IVXL]{1,6}[ \t]*[-–—][ \t])/g, "$1\n$2")
    /* (v18.64.0) o CTM de Caruaru escreve "I. exigir…", "a) em relação…": depois de ":" ou ";" também ganham linha */
    .replace(/([:;])[ \t]+([IVXL]{1,6}[.)][ \t])/g, "$1\n$2")
    .replace(/([:;])[ \t]+([a-z]\)[ \t])/g, "$1\n$2");

  /* 1) uma linha por artigo: o preâmbulo e uma peça por artigo */
  const pecas = [];
  let ultimo = 0;
  let saida = "";
  usados.forEach((c, i) => {
    const antes = arrumar(src.slice(ultimo, c.ws));
    saida += antes;
    if (i > 0) pecas[i - 1].texto = antes;
    else if (antes.trim()) pecas.preambulo = antes;
    if (c.ws > 0 && src.charAt(c.ws - 1) !== "\n") saida += "\n";
    ultimo = c.ini;
    pecas.push({ num: c.num, rotulo: c.rotulo, ini: c.ini, texto: "", resgatado: !!c.resgatado, forcado: !!c.forcado });
  });
  const fim = arrumar(src.slice(ultimo));
  saida += fim;
  if (pecas.length) pecas[pecas.length - 1].texto = fim;
  /* os cabeçalhos "Art. N" que ficaram NO MEIO de cada peça, com a posição no texto original (para "separar aqui");
   * o que a pessoa juntou de volta não conta — foi ela que disse que não é artigo */
  usados.forEach((c, i) => {
    const ate = i + 1 < usados.length ? usados[i + 1].ws : src.length;
    const re4 = new RegExp(LEI_RE_CAB_LIVRE.source, "g");
    re4.lastIndex = c.ini + 3;
    const dentro = [];
    let g;
    while ((g = re4.exec(src)) !== null && g.index < ate) {
      const pos = g.index + g[1].length;
      if (pos >= ate || (pular && pular.has(pos))) continue;
      dentro.push({ ini: pos, rotulo: g[2].replace(/\s+/g, " ").replace(/^Artigo/, "Art."), num: leiSepNumDe(g) });
    }
    pecas[i].dentro = dentro;
  });

  const achados = leiArtigos(saida);
  /* a prova dos nove: se depois de tudo o leitor não enxerga ao menos os
   * cabeçalhos que se encontrou, a proposta não vale */
  if (achados.length < usados.length) return vazio;
  return {
    aplicavel: true, texto: saida,
    artigos: usados.map((c) => ({ num: c.num, rotulo: c.rotulo })),
    quebras: (saida.match(/\n/g) || []).length - (src.match(/\n/g) || []).length,
    partes: pecas.map((p) => ({ num: p.num, rotulo: p.rotulo, ini: p.ini, texto: p.texto.replace(/\s+$/, ""), resgatado: p.resgatado,
      forcado: p.forcado, dentro: p.dentro })),
    preambulo: (pecas.preambulo || "").replace(/\s+$/, ""),
    juntados: todos - usados.length,
    rodape: rod ? { frase: rod.frase, n: rod.n } : null,
  };
}

/* =====================================================================
 * O QUE CONFERIR NA SEPARAÇÃO (v18.64.0)
 *
 * Com 652 artigos ninguém lê um por um. O app aponta os poucos lugares
 * onde a separação pode ter errado, e só eles:
 *  · "repetido"  — o mesmo número aparece mais de uma vez (no CTM de
 *    Caruaru: a redação antiga e a nova, as duas no PDF). Não é erro da
 *    separação: o passo seguinte pergunta qual redação fica.
 *  · "salto"     — depois do art. 12 vem o 15: os arts. 13 e 14 podem ter
 *    ficado grudados no 12 (cabeçalho que o app não reconheceu).
 *  · "citacao"   — o artigo anterior termina com dois-pontos ou aspas:
 *    este "artigo" pode ser a citação de outra lei (junte ao anterior).
 *  · "longo"     — bem maior que os outros: pode haver artigo dentro.
 * Devolve, para cada peça, a lista de motivos (vazia = nada a conferir).
 * ===================================================================== */
/* "longo" só para o extremo: no CTM, 18 artigos de 3 a 10 mil caracteres eram artigos grandes de verdade (com o
 * título seguinte ou o rodapé da página no fim, que a limpeza do PDF já trata); o que importa é o último artigo
 * com todos os Anexos (257 mil). Artigo engolido aparece como "dentro" (cabeçalho "Art. N" no meio do texto). */
const LEI_SEP_LONGO_MIN = 20000;
const LEI_RE_ART_DENTRO = /(?:^|[\s"“(])(Art(?:\.|igo)[ \t]*\d{1,4}(?:[ \t]*[ºo°ª])?(?:[ \t]*[-–][ \t]*[A-Z])?(?:[-–][A-Z](?![A-Za-zÀ-ú]))?)(?=[\s.\-–—)])/g;
function leiSepSuspeitas(partes) {
  const ps = partes || [];
  const conta = {};
  ps.forEach((p) => { conta[p.num] = (conta[p.num] || 0) + 1; });
  const tams = ps.map((p) => p.texto.length).sort((a, b) => a - b);
  const mediana = tams.length ? tams[Math.floor(tams.length / 2)] : 0;
  const limiteLongo = Math.max(LEI_SEP_LONGO_MIN, mediana * 6);
  return ps.map((p, i) => {
    const mot = [];
    if (p.resgatado) mot.push({ k: "resgatado" });
    if (conta[p.num] > 1) mot.push({ k: "repetido", n: conta[p.num] });
    if (i > 0) {
      const a = Math.floor(leiNumOrdem(ps[i - 1].num) / 100), b = Math.floor(leiNumOrdem(p.num) / 100);
      if (b - a > 1 && b - a < 1000) mot.push({ k: "salto", de: ps[i - 1].num, faltam: b - a - 1 });
      /* o mesmo número logo depois ("Art. 50. Respondem…:" / "Art. 50. Respondem…") é a redação antiga e a nova
       * do PDF do CTM de Caruaru — o "repetido" já cuida; dois-pontos antes de OUTRO número é que pede olhar */
      if (ps[i - 1].num !== p.num && /[:“"]\s*$/.test(ps[i - 1].texto)) mot.push({ k: "citacao", de: ps[i - 1].num });
    }
    /* da separação vem com as posições (para "separar aqui"); peça montada à mão, só os rótulos */
    const itens = Array.isArray(p.dentro) ? p.dentro
      : [...p.texto.replace(/^\s*Art(?:\.|igo)[ \t]*\d{1,4}(?:[ \t]*[ºo°ª])?(?:[ \t]*[-–][ \t]*[A-Z])?(?:[-–][A-Z](?![A-Za-zÀ-ú]))?/, "").matchAll(new RegExp(LEI_RE_ART_DENTRO.source, "g"))]
        .map((x) => ({ rotulo: x[1].replace(/\s+/g, " ") }));
    if (itens.length) mot.push({ k: "dentro", lista: itens.slice(0, 4).map((x) => x.rotulo).join(", ") + (itens.length > 4 ? "…" : ""), n: itens.length, itens });
    if (p.texto.length > limiteLongo) mot.push({ k: "longo", c: p.texto.length });
    return mot;
  });
}

/* =====================================================================
 * LIMPAR O TEXTO COLADO DE UM PDF — o app SUGERE, quem cola DECIDE
 *
 * O CASO REAL. Ctrl+A num PDF de lei (o Código Tributário de Caruaru, 296
 * páginas) traz, além da lei: o cabeçalho da prefeitura a cada página, os
 * Anexos de tabelas depois do último artigo, "Art . 382" com espaço,
 * "Art. 356. A -" no lugar de 356-A, remissões que a quebra de linha jogou
 * para o começo de uma linha ("…previstas no / artigo 16 desta Lei") e a
 * redação velha ao lado da nova DENTRO do mesmo artigo. O leitor lia tudo
 * isso como lei: artigos falsos, artigos cortados no meio, o Anexo inteiro
 * dentro do último artigo — e, na atualização de versão, centenas de
 * "mudou" e "revogado" que não eram nada disso.
 *
 * OS TIPOS DE ERRO (cada um tem um grupo abaixo e um teste):
 *   1. TEXTO QUE NÃO É LEI      cabeçalho/rodapé repetido, número de página,
 *                               caracteres invisíveis, Anexos.
 *   2. CABEÇALHO NÃO RECONHECIDO "“ Art. 162" (citação de lei alteradora),
 *                               "Art . 382", "Art. 356. A -".
 *   3. CABEÇALHO FALSO          remissão ("artigo 16 desta Lei") ou divisão
 *                               ("LIVRO II Regula…;") que a quebra de linha
 *                               pôs no começo da linha.
 *   4. REPETIÇÃO DENTRO DO ARTIGO  § velho e § novo (leiRepetidosNoArtigo).
 * O que esta função NÃO faz: decidir. Cada mudança volta com o que estava,
 * o que ficaria e por quê; quem aplica é leiAplicarPreprocesso, só com as
 * escolhas de quem colou, e nada é gravado antes disso.
 *
 * Todas as mudanças são identificadas pela linha ORIGINAL (1 = primeira),
 * então cada grupo pode ser aceito ou recusado sem mexer nos outros.
 * ===================================================================== */

/* linha que ENCERRA uma frase: o que vem depois pode ser um cabeçalho */
const LEI_RE_FIM_FRASE = /[.:;!?)\]”"’']\s*$/;
/* nota de vigência sozinha na linha: "(Redação dada pela…)" repete-se
 * centenas de vezes e NÃO é cabeçalho de página */
const LEI_RE_ANOTACAO_SOZINHA =
  /^\s*[(\[_*]*\s*(?:reda[çc][ãa]o|inclu[íi]d|revogad|renumerad|vetad|vide\b|acrescentad|com\s+a\s+reda|produ[çc][ãa]o\s+de\s+efeito|vig[êe]ncia|\(?nr\)|\(?ac\))/i;
const LEI_RE_PARAGRAFO =
  /^\s*(?:§\s*(\d{1,3})\s*[ºo°ª]?|(Par[áa]grafo\s+[úu]nico))(?=[\s.\-–—:]|$)/i;
const LEI_RE_INCISO = /^\s*[IVXLCDM]{1,7}\s*[-–—.)]\s/;
const LEI_RE_ALINEA = /^\s*[a-z]\)\s/;
const LEI_RE_ANEXO_MAIUSCULO = /^\s*ANEXO\s+([IVXLCDM]+|\d{1,3}|[ÚU]NICO)\b(.*)$/;
const LEI_RE_ANEXO_SOZINHO = /^\s*Anexo\s+([IVXLCDM]+|\d{1,3}|[úu]nico)\s*$/;
/* (v19.23.0) "A N E X O I I": o PDF da LC 15/2009 de Caruaru traz os títulos dos Anexos I a IX com as letras
 * espaçadas — não reconhecidos, as ~11 mil linhas de tabela iam parar dentro do último artigo */
const LEI_RE_ANEXO_ESPACADO = /^(\s*)A\s+N\s+E\s+X\s+O\s+((?:[IVXLCDM]\s*)+|Ú\s*N\s*I\s*C\s*O|\d(?:\s*\d){0,2})\s*$/;
/* (19.157.0) O ANEXO COM NOME: "Lista de serviços anexa à Lei Complementar nº 116, de 31 de julho de 2003." — é assim
 * que o Planalto intitula a lista da LC 116 (e "Tabela anexa à Lei…", "Quadro anexo ao Decreto…"). Sem reconhecer, as
 * ~200 linhas da lista iam parar dentro do último artigo (o Art. 10 com 29 mil caracteres). Só vale como linha de
 * TÍTULO: começa com a palavra da lista e é curta — "no subitem 7.02 da lista anexa" no meio de um inciso não é. */
const LEI_RE_ANEXO_NOMEADO = /^\s*(?:Lista|Tabela|Quadro|Rela[çc][ãa]o|Rol|Mapa|Planilha|Modelo|Formul[áa]rio)\b[^\n]{0,80}?\banex[ao]s?\s+(?:[àa]|ao|aos|[àa]s)\s+(?:presente\s+|esta\s+|este\s+)?(?:Lei|Decreto|Medida|Resolu[çc][ãa]o|Emenda|Portaria|Instru[çc][ãa]o)\b[^\n]{0,120}$/i;
function leiEhAnexoNomeado(x) { const s = String(x || ""); return s.trim().length <= 220 && LEI_RE_ANEXO_NOMEADO.test(s); }
function leiEhTituloDeAnexo(x) {
  return LEI_RE_ANEXO_MAIUSCULO.test(x) || LEI_RE_ANEXO_SOZINHO.test(x) || LEI_RE_ANEXO_ESPACADO.test(x) || leiEhAnexoNomeado(x);
}
const LEI_RE_INVISIVEIS = /[­​-‍⁠﻿]/g;

/* A linha tem cara de ESTRUTURA da lei (e por isso não pode ser tomada por
 * cabeçalho de página repetido)? */
/* LINHA DE CONTEÚDO, NÃO DE CABEÇALHO DE PÁGINA. Um item numerado ("1. os incisos I e II do caput; e") ou uma
 * linha que termina em ";" ou ":" é parte de uma lista da lei. Ela pode se repetir de verdade (a LC 214 repete
 * "1. os incisos I e II do caput; e" em quatro alíneas) e não é o cabeçalho do PDF: tomá-la por cabeçalho
 * APAGAVA texto de lei por padrão. Cabeçalho de página não começa com numeração nem termina assim. */
const LEI_RE_ITEM_NUMERADO = /^\s*\d{1,3}\s*[.)]\s+\S/;
/* (19.106.0) A LINHA DA PENA ("Pena - reclusão, de 4 (quatro) a 8 (oito) anos, e multa."): uma lei penal repete a mesma
 * pena em vários crimes, espaçada como um rodapé — e nunca é cabeçalho de página. */
const LEI_RE_LINHA_PENA = /^\s*Penas?\s*[-–—:]\s*\S/i;
/* (19.232.0) NADA DE LEI SAI SEM PROVA. "MULTA - equivalente a 50% (cinquenta por cento) do valor do imposto." aparece
 * três vezes na Lei 5.900/1996 de Alagoas (arts. 80, 81 e 82), espaçada como um rodapé — e a limpeza a apagava como
 * cabeçalho de página. Linha com percentual, valor em reais, "por cento", "equivalente a N" ou que começa com
 * "Multa"/"Pena" é TEXTO DE LEI: nunca é cabeçalho, e qualquer sugestão de apagar que a alcance vem desmarcada e
 * avisada (leiPreprocessar, no fim). */
const LEI_RE_SINAL_CONTEUDO = /\d\s*%|\bR\$\s*\d|\bpor\s+cento\b|^\s*(?:multas?|penas?)\b|\bequivalente\s+a\s+\d/i;
function leiLinhaDeConteudo(linha) {
  const s = String(linha || "").trim();
  return LEI_RE_ITEM_NUMERADO.test(s) || /[;:]\s*$/.test(s) || /[;,]\s*(?:e|ou)\s*$/i.test(s);
}

/* (v19.23.0) UM PEDAÇO DE FRASE NÃO É CABEÇALHO DE PÁGINA: começa em minúscula ("de 09 de outubro de 2009)"), começa
 * com número e segue frase ("018, de 09 de…"), ou fecha um parêntese que não abriu na mesma linha — o fim de uma nota
 * "(Redação dada pela Lei Complementar nº 018, de 09 de outubro de 2009)" partida pela quebra de linha do PDF */
/* a palavra da divisão ("livro", "titulo", "capitulo"…), sem acento, para comparar itens da mesma lista */
function leiTipoDivisao(x) {
  const m = String(x || "").trim().match(/^[\s>*]*([A-Za-zÀ-ú]+)/);
  return m ? m[1].normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() : "";
}

function leiPedacoDeFrase(linha) {
  const s = String(linha || "").trim();
  if (/^[a-zà-ÿ]/.test(s)) return true;
  if (/^\d+[,.]?\s+[a-zà-ÿ]/.test(s)) return true;
  if (/\)\.?\s*$/.test(s) && s.indexOf("(") < 0) return true;
  return false;
}

function leiLinhaEstrutural(linha) {
  const s = String(linha || "");
  return LEI_RE_ARTIGO.test(s) || LEI_RE_DIVISAO.test(s)
    || LEI_RE_PARAGRAFO.test(s) || LEI_RE_INCISO.test(s) || LEI_RE_ALINEA.test(s)
    || LEI_RE_ANOTACAO_SOZINHA.test(s)
    || LEI_RE_ANEXO_MAIUSCULO.test(s) || LEI_RE_ANEXO_SOZINHO.test(s) || leiEhAnexoNomeado(s);
}

/* números de página: só as formas que não deixam dúvida ("Página 3 de 296",
 * "3 / 296") — o número solto só conta quando forma uma SEQUÊNCIA */
const LEI_RE_PAGINA_CLARA =
  /^\s*(?:(?:p[áa]g(?:ina)?\.?|page)\s*\d{1,4}(?:\s*(?:\/|de|of)\s*\d{1,4})?|[-–—]?\s*\d{1,4}\s*(?:\/|de)\s*\d{1,4}\s*[-–—]?)\s*$/i;
const LEI_RE_PAGINA_SOLTA = /^\s*(\d{1,4})\s*$/;

/* =====================================================================
 * O TACHADO DO PLANALTO — o texto antigo e o revogado
 *
 * O Planalto marca o texto substituído ou revogado SÓ com o risco: na LC 214 são 607 trechos tachados no HTML
 * (9 tabelas de anexo inteiras e 49 trechos de prosa, entre eles o inciso II antigo do art. 152). O texto puro
 * perde o risco: o texto antigo aparece ao lado do novo (e vira "artigo repetido"), e as tabelas revogadas
 * entram como se valessem. Copiando COM FORMATAÇÃO, o risco viaja no HTML da área de transferência.
 *
 * COMO ENTRA: o texto puro continua sendo a base (é o que a pessoa colaria de qualquer jeito). O HTML só diz QUAIS
 * letras estão riscadas — as duas versões precisam ter as MESMAS letras, na mesma ordem (ignorando espaço); se não
 * tiverem, nada é marcado (nunca se marca no lugar errado). Cada trecho riscado vira ~~trecho~~ dentro da linha,
 * sem mudar o número de linhas. A revisão da colagem mostra os trechos e a pessoa decide (aceitar = sai da lei;
 * recusar = fica como texto comum); nenhuma marca ~~ chega a ser guardada.
 * ===================================================================== */
const LEI_RE_TCH_G = /~~([^~\n]+?)~~/g;
const LEI_ENTIDADES = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", ordm: "º", ordf: "ª", sect: "§", ndash: "–", mdash: "—",
  ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’", hellip: "…", bull: "•", middot: "·", deg: "°", laquo: "«", raquo: "»",
  aacute: "á", agrave: "à", acirc: "â", atilde: "ã", ccedil: "ç", eacute: "é", ecirc: "ê", iacute: "í", oacute: "ó", ocirc: "ô",
  otilde: "õ", uacute: "ú", uuml: "ü", Aacute: "Á", Agrave: "À", Acirc: "Â", Atilde: "Ã", Ccedil: "Ç", Eacute: "É", Ecirc: "Ê",
  Iacute: "Í", Oacute: "Ó", Ocirc: "Ô", Otilde: "Õ", Uacute: "Ú" };
function leiDecodificarEntidades(s) {
  return String(s).replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([A-Za-z]{2,8}));/g, (m, d, h, nome) => {
    if (d || h) { try { return String.fromCodePoint(d ? Number(d) : parseInt(h, 16)); } catch (e) { return m; } }
    return Object.prototype.hasOwnProperty.call(LEI_ENTIDADES, nome) ? LEI_ENTIDADES[nome] : m;
  });
}

/* o HTML da área de transferência em pedaços de texto, com "riscado ou não" em cada um. Sem DOM (roda nos testes) */
/* a quebra de cada bloco: "\u0001" = uma quebra, "\u0002" = linha em branco. Quebras vizinhas se FUNDEM (o
 * fecha-</tr> e o abre-<tr> dão UMA quebra, e não uma linha em branco): ver leiHtmlParaTexto */
const LEI_BLOCOS_HTML = { p: "\u0002", div: "\u0001", tr: "\u0001", li: "\u0001", table: "\u0001", ul: "\u0001", ol: "\u0001", blockquote: "\u0001", pre: "\u0001", center: "\u0001",
  section: "\u0001", article: "\u0001", h1: "\u0002", h2: "\u0002", h3: "\u0002", h4: "\u0002", h5: "\u0002", h6: "\u0002", hr: "\u0002" };
function leiSegmentosDoHtml(html, opc) {
  const seg = [];
  const pilha = [];
  const blocos = !!(opc && opc.blocos);
  let riscado = 0, pulando = 0, ligado = 0;
  const VAZIAS = { br: 1, img: 1, hr: 1, meta: 1, link: 1, input: 1, wbr: 1 };
  /* (19.233.0) "<!DOCTYPE html>" e outras declarações "<!…>" também são marcação (sobrava "!DOCTYPE html>" no texto) */
  const re = /<!--[\s\S]*?-->|<![^>]*>|<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>|([^<]+)/g;
  let m;
  while ((m = re.exec(String(html == null ? "" : html)))) {
    if (m[4] !== undefined) {
      if (!pulando) {
        const tx = leiDecodificarEntidades(m[4]);
        /* no modo "blocos" o texto sai como o navegador o mostra: espaço e quebra de linha do código valem UM espaço */
        seg.push({ t: blocos ? tx.replace(/[ \t\r\n\f\u00a0]+/g, " ") : tx, s: riscado > 0, a: ligado > 0 });
      }
      continue;
    }
    if (!m[2]) continue;
    const tag = m[2].toLowerCase();
    if (blocos && !pulando && (LEI_BLOCOS_HTML[tag] || tag === "td" || tag === "th")) {
      if (m[1] && (tag === "td" || tag === "th")) seg.push({ t: "\t", s: false });
      else if (!(tag === "td" || tag === "th")) seg.push({ t: LEI_BLOCOS_HTML[tag], s: false });
    }
    if (VAZIAS[tag]) { if (tag === "br" && !m[1] && !pulando) seg.push({ t: "\n", s: false }); continue; }
    if (m[1]) {
      for (let k = pilha.length - 1; k >= 0; k--) {
        if (pilha[k].tag !== tag) continue;
        pilha.splice(k).forEach((e) => { if (e.r) riscado--; if (e.p) pulando--; if (e.l) ligado--; });
        break;
      }
      continue;
    }
    if (/\/\s*$/.test(m[3])) continue;
    const e = { tag, r: tag === "strike" || tag === "s" || tag === "del" || /text-decoration(?:-line)?\s*:[^;"']*line-through/i.test(m[3]),
      p: tag === "script" || tag === "style" || tag === "head" || tag === "title",
      /* (19.161.0) o link: no Planalto ele fica FORA do <strike> mesmo no meio de um trecho riscado (leiRiscarLinkIlhado) */
      l: tag === "a" && /\bhref\s*=/i.test(m[3]) };
    if (e.r) riscado++;
    if (e.l) ligado++;
    if (e.p) pulando++;
    pilha.push(e);
  }
  return seg;
}

/* (19.161.0) O LINK NO MEIO DO RISCADO. O Planalto risca o artigo revogado com <strike>, mas o link para a lei citada
 * fica FORA dele: "<strike>Art. 53. O art. 1º da </strike><a>Lei nº 7.347, de 24 de julho de 1985</a><strike>, passa a
 * vigorar…</strike> (Revogado pela…)" (Estatuto da Cidade). Tirar o riscado deixava "Lei nº 7.347, de 24 de julho de
 * 1985" solto, e a lei ficava com "Art. 53. (Revogado) Lei nº 7.347… (Revogado pela…)". Um trecho SEM risco que é só
 * link (com espaço e pontuação), com riscado logo antes e logo depois NA MESMA LINHA, é parte do riscado. */
function leiRiscarLinkIlhado(plain, flag, link) {
  const n = plain.length;
  const neutro = (i) => /[ \t\u00a0]/.test(plain[i]) || (!link[i] && /[^\p{L}\p{N}\s]/u.test(plain[i]));
  let i = 0;
  while (i < n) {
    if (flag[i] || !link[i]) { i++; continue; }
    let a = i;
    while (a > 0 && !flag[a - 1] && neutro(a - 1)) a--;
    let b = i;
    while (b < n && !flag[b] && (link[b] || neutro(b))) b++;
    if (a > 0 && flag[a - 1] && b < n && flag[b] && b - a <= 160) for (let k = a; k < b; k++) flag[k] = true;
    i = Math.max(b, i + 1);
  }
}

/* o texto puro com ~~…~~ em volta do que o HTML tem riscado → { texto, n, motivo } (n = trechos marcados) */
/* (19.165.0) o último HTML lido (arquivo .htm ou colagem com formatação): o "caso de teste" das correções leva o trecho */
let leiHtmlUltimo = "";
function leiMarcarTachado(plain, html) {
  plain = String(plain == null ? "" : plain);
  try { leiHtmlUltimo = String(html || "").slice(0, 4000000); } catch (e) {}
  const seg = leiSegmentosDoHtml(html);
  const tem = /[\p{L}\p{N}]/u;
  if (!seg.some((x) => x.s && tem.test(x.t))) return { texto: plain, n: 0, motivo: "sem_tachado" };
  for (const f of [/\s/, /[^\p{L}\p{N}]/u]) {
    const hc = [], hs = [], ha = [], pi = [];
    seg.forEach((sg) => { for (let i = 0; i < sg.t.length; i++) if (!f.test(sg.t[i])) { hc.push(sg.t[i]); hs.push(sg.s); ha.push(!!sg.a); } });
    for (let i = 0; i < plain.length; i++) if (!f.test(plain[i])) pi.push(i);
    if (hc.length !== pi.length) continue;
    let igual = true;
    /* sem diferenciar maiúscula: o CSS do Planalto usa text-transform:uppercase ("com bens e serviços" no HTML vira
     * maiúsculo no texto copiado). Só a CAIXA pode diferir — as letras, na mesma ordem, têm de ser as mesmas. */
    for (let k = 0; k < pi.length; k++) if (hc[k] !== plain[pi[k]] && hc[k].toLowerCase() !== plain[pi[k]].toLowerCase()) { igual = false; break; }
    if (!igual) continue;
    const flag = new Array(plain.length).fill(false);
    const link = new Array(plain.length).fill(false);
    pi.forEach((pos, k) => { flag[pos] = hs[k]; link[pos] = ha[k]; });
    leiRiscarLinkIlhado(plain, flag, link);
    /* o que o filtro descartou (pontuação, no 2º filtro) acompanha o riscado que vem logo antes */
    if (f.source !== "\\s") for (let i = 1; i < plain.length; i++) if (!flag[i] && f.test(plain[i]) && !/\s/.test(plain[i]) && flag[i - 1]) flag[i] = true;
    let n = 0;
    const saida = plain.split("\n").reduce((acc, linha, li, todas) => {
      const ini = acc.pos;
      let out = "", k = 0;
      while (k < linha.length) {
        if (!flag[ini + k] || /\s/.test(linha[k])) { out += linha[k]; k++; continue; }
        let fim = k;
        while (fim < linha.length && (flag[ini + fim] || /\s/.test(linha[fim]))) fim++;
        while (fim > k && /\s/.test(linha[fim - 1])) fim--;
        const trecho = linha.slice(k, fim);
        /* (19.161.0) a linha INTEIRA riscada sem letra ("......." no artigo citado e revogado) também é marcada: sem isso
         * ela ficava sozinha no texto e partia o bloco riscado em dois */
        const linhaToda = trecho.length >= 3 && trecho === linha.trim();
        if ((tem.test(trecho) || linhaToda) && trecho.indexOf("~") < 0) { out += "~~" + trecho + "~~"; n++; } else out += trecho;
        k = fim;
      }
      acc.linhas.push(out);
      acc.pos = ini + linha.length + 1;
      return acc;
    }, { linhas: [], pos: 0 }).linhas.join("\n");
    /* (19.219.0) as sobras do riscado do Planalto, acertadas aqui (vale para .htm, .docx, PDF e colagem) */
    const ajustado = n ? leiTachadoAjustar(saida) : saida;
    const n2 = n ? (ajustado.match(LEI_RE_TCH_G) || []).length : 0;
    return { texto: ajustado, n: n2, motivo: n2 ? "" : "sem_tachado" };
  }
  return { texto: plain, n: 0, motivo: "nao_alinhou" };
}

/* (19.219.0) AS SOBRAS DO RISCADO. Na LC 123/2006 salva do Planalto, tirar o riscado deixava três tipos de lixo:
 *  · o ORDINAL riscado colado no número: "no § 2<s>º</s> deste artigo" (40 vezes) — tirar dava "§ 2 deste artigo".
 *    Um "º" (ou "o", "ª") sozinho, riscado e grudado num algarismo, é defeito de marcação: volta a ser texto. A não ser
 *    que outro ordinal venha logo depois ("1~~o~~º": a troca do "o" pelo "º"), aí o riscado sai como sempre;
 *  · o PARÊNTESE que fecha o riscado ficou de fora do risco: "(Incluído pela … de 2014~~)" — sobrava "IV - )". O ")"
 *    logo depois de um riscado que abriu "(" e não fechou entra no riscado;
 *  · o RÓTULO da redação antiga sem risco: "§ 8º ~~texto antigo~~", seguido de "§ 8º texto novo" (13 vezes) — sobrava
 *    "§ 8º" sozinho (ou "I -", um inciso fantasma antes do inciso I de verdade). Se, tirado o riscado, a linha fica só
 *    com o rótulo e a próxima linha viva começa pelo MESMO rótulo, a linha toda era a redação antiga: sai inteira.
 *    Sem a repetição logo abaixo (o dispositivo pode ter sido revogado), a linha fica como estava. */
const LEI_RE_ROTULO_DISP = /^(?:Art(?:igo)?\.?\s*\d{1,4}\s*[ºo°ª]?(?:\s*-\s*[A-Z]{1,2})?|§+\s*\d{1,3}\s*[ºo°ª]?(?:\s*-\s*[A-Z]{1,2})?|Par[áa]grafo\s+[úu]nico|[IVXLCDM]{1,8}(?:\s*-\s*[A-Z]{1,2})?(?=\s*[-–—])|[a-z]\))/;
function leiRotuloNormal(s) {
  return String(s == null ? "" : s).replace(/\s+/g, "").replace(/(\d)[o°]/g, "$1º").replace(/[.\-–—:]+$/, "").toLowerCase();
}
function leiRotuloDe(viva) {
  const m = String(viva == null ? "" : viva).trim().match(LEI_RE_ROTULO_DISP);
  return m ? leiRotuloNormal(m[0]) : "";
}
function leiTachadoAjustar(texto) {
  let s = String(texto == null ? "" : texto);
  s = s.replace(/(\d)~~([ºo°ª])~~(?![ºo°ª])/g, "$1$2");
  s = s.replace(/~~([^~\n]+?)~~\)/g, (m, x) => ((x.match(/\(/g) || []).length > (x.match(/\)/g) || []).length ? "~~" + x + ")~~" : m));
  const L = s.split("\n");
  const viva = (x) => leiTirarTachado(x, true).trim();
  for (let i = 0; i < L.length; i++) {
    const x = L[i];
    if (x.indexOf("~~") < 0) continue;
    const fica = viva(x);
    if (!fica || fica.length > 12) continue;
    const rot = leiRotuloDe(fica);
    if (!rot || leiRotuloNormal(fica) !== rot) continue;
    let prox = "";
    for (let k = i + 1; k < L.length && k <= i + 12 && !prox; k++) prox = viva(L[k]);
    if (!prox || leiRotuloDe(prox) !== rot) continue;
    const recuo = (x.match(/^\s*/) || [""])[0];
    L[i] = recuo + "~~" + x.replace(/~~/g, "").trim() + "~~";
  }
  return L.join("\n");
}

/* O HTML DE UMA PÁGINA SALVA → texto puro, com as quebras que o navegador faria (parágrafo, linha de tabela, célula com tab) */
function leiHtmlParaTexto(html) {
  return leiSegmentosDoHtml(html, { blocos: true }).map((x) => x.t).join("")
    .replace(/[ \t\n]*([\u0001\u0002][\u0001\u0002 \t\n]*)/g, (m, r) => (r.indexOf("\u0002") >= 0 ? "\n\n" : "\n"))
    .replace(/[ \t]*\n[ \t]*/g, "\n").replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").replace(/^\s+|\s+$/g, "");
}

/* os bytes de um arquivo .htm → texto. O Planalto salva em windows-1252 (ISO-8859-1): decodificar como UTF-8 troca
 * "ç" e "ã" por lixo. O charset vem da tag <meta>; sem ela, UTF-8 se for válido, senão windows-1252. */
function leiCharsetDoHtml(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let cab = "";
  for (let i = 0; i < Math.min(u8.length, 4096); i++) cab += String.fromCharCode(u8[i]);
  const m = cab.match(/charset\s*=\s*["']?\s*([A-Za-z0-9_\-]+)/i);
  return m ? m[1].toLowerCase() : "";
}
function leiDecodificarArquivoHtml(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  /* (19.299.0) o Planalto tem página em UTF-16 (a Lei Maria da Penha): a marca dos dois primeiros bytes diz qual */
  if (u8[0] === 0xFF && u8[1] === 0xFE) return new TextDecoder("utf-16le").decode(u8);
  if (u8[0] === 0xFE && u8[1] === 0xFF) return new TextDecoder("utf-16be").decode(u8);
  const cs = leiCharsetDoHtml(u8);
  if (cs) { try { return new TextDecoder(cs).decode(u8); } catch (e) { /* charset que o navegador não conhece: cai abaixo */ } }
  try { return new TextDecoder("utf-8", { fatal: true }).decode(u8); } catch (e) { return new TextDecoder("windows-1252").decode(u8); }
}
/* =====================================================================
 * (19.233.0) O BLOCO DA LEI NA PÁGINA — pela ESTRUTURA do HTML, não pelo texto
 *
 * A página salva de um site (LegisWeb e parecidos) traz a lei dentro de um bloco e, em volta, o menu ("Dúvidas
 * Frequentes", "Esqueci minha senha"…), o rodapé (telefones, "Política de Privacidade", cookies) e os formulários
 * (login, "Agende uma apresentação"). Lido como texto, tudo isso virava lei — e o rodapé, colado no último anexo.
 *
 * A REGRA, para qualquer site: o bloco da lei é o elemento MAIS INTERNO que contém pelo menos 80% dos "Art. N" da
 * página. Dele se sobe um nível de cada vez só enquanto o que vem junto é pouco (até 1.500 caracteres — o título, a
 * data de publicação, a ementa) e não tem cara de site (telefone 0800, login, senha, cookies, privacidade, área do
 * assinante), ou quando o que vem junto é um ANEXO sem cara de site. Página sem artigos (menos de 5), ou cuja lei é a
 * página inteira (o Planalto: tudo no <body>), não é cortada.
 * ===================================================================== */
const LEI_RE_HTML_NAVEGACAO = /\b(?:class|id|role)\s*=\s*["'][^"']*(?:breadcrumb|navbar|navigation|hidden-print|d-print-none|no-?print|share|compartilh|social|redes-sociais)[^"']*["']/i;
const LEI_RE_MOLDURA_SITE = /\b0800\b|fale conosco|pol[íi]tica de privacidade|termos? de uso|\bcookies?\b|esqueci (?:a |minha )?senha|\blogin\b|\bsenha\s*:|[áa]rea do assinante|whatsapp|direitos reservados/i;
function leiHtmlBlocoDaLei(html) {
  const s = String(html == null ? "" : html);
  const VAZIAS = { br: 1, img: 1, hr: 1, meta: 1, link: 1, input: 1, wbr: 1, area: 1, base: 1, col: 1, source: 1, param: 1, track: 1, embed: 1 };
  const raiz = { tag: "#", ini: 0, fim: s.length, arts: 0, txt: 0, pai: null, filhos: [] };
  let atual = raiz, pulando = 0, m;
  const re = /<!--[\s\S]*?-->|<![^>]*>|<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>|([^<]+)/g;
  while ((m = re.exec(s))) {
    if (m[4] !== undefined) {
      if (pulando) continue;
      const n = (m[4].match(/\bArt(?:igo)?\s*\.?\s*\d/g) || []).length;
      const tam = m[4].replace(/\s+/g, " ").trim().length;
      for (let e = atual; e; e = e.pai) { e.arts += n; e.txt += tam; }
      continue;
    }
    if (!m[2]) continue;
    const tag = m[2].toLowerCase();
    if (VAZIAS[tag]) continue;
    if (m[1]) {
      for (let e = atual; e && e !== raiz; e = e.pai) {
        if (e.tag !== tag) continue;
        if (e.pula) pulando = Math.max(0, pulando - 1);
        e.fim = m.index + m[0].length;
        atual = e.pai;
        break;
      }
      continue;
    }
    if (/\/\s*$/.test(m[3])) continue;
    const no = { tag, ini: m.index, fim: s.length, arts: 0, txt: 0, pai: atual, filhos: [], pula: /^(?:script|style|head|title|noscript|template)$/.test(tag),
      /* navegação, compartilhar, botões e o que o próprio site marca como "não imprimir" */
      lixo: /^(?:nav|form|button|select|aside)$/.test(tag) || LEI_RE_HTML_NAVEGACAO.test(m[3] || "") };
    atual.filhos.push(no);
    atual = no;
    if (no.pula) pulando++;
  }
  const total = raiz.arts;
  if (total < 5) return null;
  let b = null, prof = -1;
  (function andar(e, p) {
    if (e.arts < total * 0.8) return;
    if (p > prof) { b = e; prof = p; }
    e.filhos.forEach((f) => andar(f, p + 1));
  })(raiz, 0);
  const inteira = (e) => !e || e === raiz || e.tag === "html" || e.tag === "body";
  if (inteira(b)) return null;
  /* (19.299.0) ARTIGO DO LADO DE FORA. O Planalto deixa <font> sem fechar: o bloco com 80% dos artigos era um pedaço, e o
   * começo da lei sumia sem aviso (o CPP perdia os arts. 1 a 144, a LAI os 1 a 8, a Lei 8.397 os 1 e 2). Se há, fora do
   * bloco, linha que COMEÇA por um artigo que o bloco não tem, o bloco cresce; se ele já é quase a página, vale a página. */
  const artsDe = (tx) => new Set((tx.match(/^[ \t~"“]*Art(?:igo)?\s*\.?\s*\d[\d.]*(?:\s*[º°oª])?(?:\s*-\s*[A-Z]{1,2}(?![a-zà-ú]))?/gim) || []).map((x) => x.replace(/^[^A-Za-z]*art(?:igo)?\s*\.?\s*/i, "").replace(/[.\sº°oª]/g, "").toUpperCase()));
  const perde = (ini, fim, e) => {
    const dentro = artsDe(leiHtmlParaTexto(s.slice(e.ini, e.fim)));
    return Array.from(artsDe(leiHtmlParaTexto(s.slice(ini, e.ini) + "<div></div>" + s.slice(e.fim, fim)))).some((n) => !dentro.has(n));
  };
  const fora = (p, e) => leiHtmlParaTexto(s.slice(p.ini, e.ini) + "<div></div>" + s.slice(e.fim, p.fim));
  while (b.pai && !inteira(b.pai)) {
    const p = b.pai;
    if (p.arts > b.arts && perde(p.ini, p.fim, b)) { b = p; continue; }
    const f = fora(p, b);
    if (LEI_RE_MOLDURA_SITE.test(f)) break;
    if (p.txt - b.txt <= 1500 || /\bANEXO\b/.test(f)) { b = p; continue; }
    break;
  }
  if (raiz.arts > b.arts && perde(0, s.length, b)) return null;
  /* dentro do bloco: os trechos de navegação (caminho de páginas, "Voltar", "Compartilhar:", botões) sem artigo nenhum */
  const lixo = [];
  (function achar(e) { e.filhos.forEach((f) => { if (f.lixo && !f.arts) lixo.push([f.ini, f.fim]); else achar(f); }); })(b);
  let limpo = "", pos = b.ini;
  lixo.forEach(([a, z]) => { limpo += s.slice(pos, a) + "<div></div>"; pos = z; });
  limpo += s.slice(pos, b.fim);
  /* (19.293.0) O TÍTULO QUE FICOU DO LADO DE FORA. O Planalto salva alguns decretos com o título num <blockquote> e o
   * resto da norma num <font> sem fechar ao lado: o bloco escolhido era o <font>, e "DECRETO Nº 11.462, DE 31 DE MARÇO
   * DE 2023" ficava de fora — a sugestão de nome caía na primeira lei citada na ementa ("Lei 14.133/2021"). Quando o
   * bloco não tem título e uma das últimas linhas antes dele é título de norma, ela entra no começo do bloco. */
  let titulo = "";
  try {
    if (!leiIdentificar(leiHtmlParaTexto(limpo.slice(0, 20000)), total)) {
      const antes = leiHtmlParaTexto(s.slice(0, b.ini)).split("\n").map((x) => x.trim()).filter(Boolean).slice(-15).reverse();
      const achou = antes.find((x) => x.length <= 200 && !LEI_RE_MOLDURA_SITE.test(x) && leiIdentificar(x, total));
      if (achou) {
        titulo = achou;
        limpo = "<p>" + achou.replace(/&/g, "&amp;").replace(/</g, "&lt;") + "</p>" + limpo;
      }
    }
  } catch (e) { titulo = ""; }
  const deFora = leiHtmlParaTexto(s.slice(0, b.ini) + "<div></div>" + lixo.map(([a, z]) => s.slice(a, z)).join("<div></div>") + "<div></div>" + s.slice(b.fim));
  if (!deFora.trim()) return null;
  return { ini: b.ini, fim: b.fim, tag: b.tag, html: limpo, fora: deFora.length, amostra: deFora.replace(/\s+/g, " ").trim().slice(0, 160), titulo };
}

/* o arquivo → { texto, n, motivo, bloco }: o texto puro (sem a página em volta) com ~~ em volta do que está riscado;
 * bloco = { fora, amostra } quando a moldura do site ficou de fora (leiHtmlBlocoDaLei) */
function leiTextoDeArquivoHtml(bytes) {
  const html0 = typeof bytes === "string" ? bytes : leiDecodificarArquivoHtml(bytes);
  let bloco = null;
  try { bloco = leiHtmlBlocoDaLei(html0); } catch (e) { bloco = null; }
  const html = bloco ? bloco.html : html0;
  const plain = leiHtmlParaTexto(html);
  if (!plain) return { texto: "", n: 0, motivo: "vazio" };
  const r = leiMarcarTachado(plain, html);
  return { texto: r.texto, n: r.n, motivo: r.motivo, bloco: bloco ? { fora: bloco.fora, amostra: bloco.amostra, titulo: bloco.titulo || "" } : null };
}

/* =====================================================================
 * ABRIR UM ARQUIVO DO WORD (.docx) — v18.63.0
 *
 * A lei que só existe em PDF (o Código Tributário de Caruaru) colada do
 * leitor de PDF chega numa linha só, ou com quebra no meio de cada frase,
 * e sem o risco do texto revogado. Abrir o PDF no Word (ou no Google
 * Documentos), salvar como .docx e abrir o arquivo aqui entrega um
 * PARÁGRAFO POR LINHA e, quando o conversor o manteve, o riscado.
 *
 * COMO: o .docx é um pacote com word/document.xml. Cada parágrafo (w:p)
 * vira <p>, cada trecho (w:r) com <w:strike/> ou <w:dstrike/> vira <s>, a
 * tabela vira <table>/<tr>/<td>, e o resultado segue o MESMO caminho do .htm
 * salvo (leiTextoDeArquivoHtml) — o texto e o riscado saem do mesmo lugar.
 * Fica de fora: o texto apagado em "controlar alterações" (w:del), a cópia
 * de reserva das caixas de texto (mc:Fallback, que repetiria o texto) e o
 * risco do SINAL de parágrafo (w:pPr/w:rPr), que não risca texto nenhum.
 * ===================================================================== */
function leiDocxXmlParaHtml(xml) {
  const src = String(xml == null ? "" : xml)
    .replace(/<mc:Fallback\b[\s\S]*?<\/mc:Fallback>/g, "")
    .replace(/<w:del\b[^>]*\/>/g, "")
    .replace(/<w:del\b[\s\S]*?<\/w:del>/g, "");
  const esc = (s) => s.replace(/&(?![A-Za-z]{2,8};|#\d{1,7};|#[xX][0-9a-fA-F]{1,6};)/g, "&amp;").replace(/</g, "&lt;");
  /* na célula, os parágrafos se separam por espaço ANTES do 2º (um espaço no fim colaria no tab da célula) */
  let out = "", noPPr = 0, noRPr = false, risco = false, noTexto = false, celula = 0, parNaCelula = 0;
  const re = /<(\/?)([A-Za-z][\w.]*:[\w.]+|[A-Za-z][\w.]*)\b([^>]*?)(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(src))) {
    if (m[5] !== undefined) { if (noTexto) out += risco ? "<s>" + esc(m[5]) + "</s>" : esc(m[5]); continue; }
    const fecha = !!m[1], tag = m[2], vazia = !!m[4], at = m[3] || "";
    switch (tag) {
      case "w:p":
        if (celula) { if (!fecha && parNaCelula++) out += " "; }
        else if (fecha) out += "</p>\n";
        else out += vazia ? "<p></p>\n" : "<p>";
        break;
      case "w:pPr": if (!vazia) noPPr += fecha ? -1 : 1; break;
      case "w:r": if (!fecha) risco = false; break;
      case "w:rPr": if (!noPPr && !vazia) noRPr = !fecha; break;
      case "w:strike": case "w:dstrike":
        if (noRPr && !fecha) risco = !/w:val\s*=\s*["'](?:0|false|off)["']/i.test(at);
        break;
      case "w:t": case "w:delText": if (!vazia) noTexto = !fecha && tag === "w:t"; break;
      case "w:tab": if (!fecha) out += " "; break;
      case "w:br": case "w:cr": if (!fecha) out += "<br>"; break;
      case "w:tbl": out += fecha ? "</table>\n" : "<table>"; break;
      case "w:tr": out += fecha ? "</tr>" : "<tr>"; break;
      case "w:tc": if (fecha) { celula--; out += "</td>"; } else { celula++; parNaCelula = 0; out += "<td>"; } break;
      default: break;
    }
  }
  return out;
}
/* os bytes de um .docx → { texto, n, motivo } (como leiTextoDeArquivoHtml). Zip: o JSZip do app (ou o dos testes) */
async function leiTextoDeDocx(bytes, Zip) {
  const Z = Zip || (typeof JSZip !== "undefined" ? JSZip : null);
  if (!Z) return { texto: "", n: 0, motivo: "sem_zip" };
  let pac;
  try { pac = await Z.loadAsync(bytes); } catch (e) { return { texto: "", n: 0, motivo: "nao_docx" }; }
  const doc = pac && pac.file && pac.file("word/document.xml");
  if (!doc) return { texto: "", n: 0, motivo: "nao_docx" };
  const xml = await doc.async("string");
  const r = leiTextoDeArquivoHtml(leiDocxXmlParaHtml(xml));
  return { texto: r.texto, n: r.n, motivo: r.texto ? r.motivo : "vazio" };
}
/* que tipo de arquivo é: pelo nome e, sem extensão conhecida, pela assinatura (o .docx é um zip: "PK") */
function leiTipoDeArquivo(nome, bytes) {
  const n = String(nome || "").toLowerCase();
  if (/\.docx$/.test(n)) return "docx";
  if (/\.html?$/.test(n)) return "htm";
  if (/\.(doc|pdf|odt|rtf|txt)$/.test(n)) return n.split(".").pop();
  const u8 = bytes ? new Uint8Array(bytes.slice ? bytes.slice(0, 4) : bytes) : null;
  if (u8 && u8[0] === 0x50 && u8[1] === 0x4b) return "docx";
  return "htm";
}

/* tira os trechos marcados (remover) ou só as marcas, deixando o texto (não remover) */
function leiTirarTachado(linha, remover) {
  const s = String(linha == null ? "" : linha);
  if (!remover) return s.replace(LEI_RE_TCH_G, "$1");
  const r = s.replace(/[ \t]*~~([^~\n]+?)~~[ \t]*/g, (m, x, off, todo) => (off === 0 || off + m.length === todo.length ? "" : " "));
  return r.trim() ? r : "";
}
function leiTirarMarcasTachado(texto) { return String(texto == null ? "" : texto).replace(LEI_RE_TCH_G, "$1"); }

/* SÓ O IDENTIFICADOR DO DISPOSITIVO ESTÁ RISCADO ("ANEXO XIV", "Art. 217.", "§ 5º", "I -", "c)") e a nota
 * "(Revogado pela …)" fica ao lado, sem risco: é assim que o Planalto mostra um dispositivo revogado. Tirar o
 * número apagaria QUAL dispositivo foi revogado e deixaria a nota solta (o título do anexo XIV sumiria e a nota
 * iria parar no fim do anexo anterior). Por isso esse trecho vem com padrão "manter" (como texto comum). */
/* (v19.25.0) também o título de anexo com as letras espaçadas pelo PDF: "~~A N E X O V~~" (o Anexo V revogado da
 * LC 15/2009, com a nota "( R e v o g a d o p e l a … )" também espaçada) */
const LEI_RE_IDENT_RISCADO = /^(?:A\s?N\s?E\s?X\s?O\s+(?:[IVXLCDM]\s?)*[IVXLCDM]|Art(?:igos?|s?\.?)\s*\d{1,4}\s*[ºo°ª]?(?:\s*-\s*[A-Z])?(?:-[A-Z])?\s*\.?|§+\s*\d{1,3}\s*[ºo°ª]?(?:\s*-\s*[A-Z])?\s*\.?|Par[áa]grafo\s+[úu]nico\s*\.?|[IVXLCDM]{1,8}(?:\s*-\s*[A-Z])?\s*[-–—]?|[a-z]\)|\d{1,3}\s*[.)])$/;
const LEI_RE_NOTA_REV_INI = /^\s*\(\s*(?:Revogad|REVOGAD|Vetad|VETAD|Suprimid)/;
function leiLinhaSoIdentificadorRiscado(linhas, i) {
  const x = String(linhas[i]);
  const segs = x.match(LEI_RE_TCH_G) || [];
  if (!segs.length || !segs.every((s) => LEI_RE_IDENT_RISCADO.test(s.slice(2, -2).trim()))) return false;
  let nota = leiTirarTachado(x, true).trim();
  for (let k = i + 1; !nota && k < linhas.length && k < i + 4; k++) nota = String(linhas[k]).trim();
  return LEI_RE_NOTA_REV_INI.test(nota) || LEI_RE_NOTA_REV_INI.test(leiDesespacarNota(nota) || "");
}

/* =====================================================================
 * LETRAS DOBRADAS OU ESPAÇADAS PELO PDF (v19.25.0)
 *
 * Dois defeitos do PDF da LC 15/2009 de Caruaru que chegavam assim à lei:
 *  · o negrito simulado imprimindo cada letra duas vezes: "AAPPUURRAAÇÇÃÃOO DDOO VVAALLOORR VVEENNAALL";
 *  · a nota com as letras espaçadas e SEM o espaço entre as palavras: "( R e v o g a d o p e l a L e i … 0 1 8 / 0 9 )".
 * O primeiro se desfaz com segurança (TODA palavra da linha tem de ser letra-letra repetida). O segundo só quando a
 * linha inteira se explica por palavras de nota de alteração (redação, dada, pela, lei, complementar, revogado…),
 * números e pontuação: aí a separação é certa. Linha que não se explica fica como veio.
 * ===================================================================== */
function leiDesdobrarLetras(linha) {
  const s = String(linha == null ? "" : linha);
  const toks = s.trim().split(/\s+/).filter(Boolean);
  if (toks.length < 2 || toks.join("").length < 8) return null;
  const dobrado = (t) => t.length >= 2 && t.length % 2 === 0 && Array.from({ length: t.length / 2 }, (_, k) => t[2 * k] === t[2 * k + 1]).every(Boolean);
  if (!toks.every(dobrado)) return null;
  if (!toks.some((t) => /[A-Za-zÀ-ÿ]{2}/.test(t))) return null;
  return (s.match(/^\s*/) || [""])[0] + toks.map((t) => t.replace(/(.)\1/g, "$1")).join(" ");
}
const LEI_PALAVRAS_DE_NOTA = ["redação", "redacao", "dada", "dado", "dadas", "dados", "pela", "pelo", "pelas", "pelos", "lei", "leis",
  "complementar", "complementares", "ordinária", "municipal", "estadual", "federal", "decreto", "revogado", "revogada", "revogados",
  "revogadas", "incluído", "incluída", "incluídos", "incluídas", "acrescido", "acrescida", "acrescentado", "acrescentada", "alterado",
  "alterada", "nova", "novo", "vetado", "vetada", "suprimido", "suprimida", "emenda", "constitucional", "anexo", "conforme", "art",
  "arts", "artigo", "parágrafo", "inciso", "alínea", "de", "do", "da", "dos", "das", "e", "em", "nº", "n°", "no", "n", "janeiro",
  "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
function leiDesespacarNota(linha) {
  const s = String(linha == null ? "" : linha);
  if (!/^\s*(?:\S ){6,}\S\s*$/.test(s)) return null;
  const junto = s.replace(/\s+/g, "");
  const baixo = junto.toLowerCase();
  const n = junto.length;
  /* melhor[i] = a separação de junto[0..i) com menos pedaços (palavra de nota, número ou pontuação) */
  const melhor = new Array(n + 1).fill(null);
  melhor[0] = [];
  for (let i = 0; i < n; i++) {
    if (!melhor[i]) continue;
    const prox = [];
    LEI_PALAVRAS_DE_NOTA.forEach((w) => { if (baixo.startsWith(w, i)) prox.push(i + w.length); });
    const num = junto.slice(i).match(/^\d+(?:[.,/]\d+)*/);
    if (num) prox.push(i + num[0].length);
    if (/[()\[\].,;:\/–\-ºª°]/.test(junto[i])) prox.push(i + 1);
    prox.forEach((j) => { const c = melhor[i].concat([junto.slice(i, j)]); if (!melhor[j] || melhor[j].length > c.length) melhor[j] = c; });
  }
  if (!melhor[n]) return null;
  let out = "";
  melhor[n].forEach((p) => {
    if (!out || /^[).,;:]/.test(p) || /[(\/]$/.test(out) || (p === "/" )) out += p;
    else out += " " + p;
  });
  return (s.match(/^\s*/) || [""])[0] + out;
}

/* (v19.24.0) O ARTIGO INTEIRO RISCADO, com o número dentro do risco: "~~Art. 72. Será sempre de trinta dias…~~". Tirar
 * o trecho tirava o "Art. 72." junto — o artigo sumia, a crítica da numeração acusava "depois do 71 vem o 75" e a lei
 * perdia o registro de que o 72 existiu e foi revogado (LC 15/2009 de Caruaru: 72–74, 219, 261–262, 298, 349, 351,
 * 486–491). Agora o cabeçalho fica e o texto vira "(Revogado)": "Art. 72. (Revogado)". Só quando esse número NÃO
 * aparece de novo sem risco — se aparece, o riscado é a redação antiga de um artigo que continua, e sai inteiro. */
function leiCabecalhoRiscado(linha) {
  const x = String(linha == null ? "" : linha);
  const m = x.match(/^\s*~~([^~\n]+?)~~/);
  if (!m) return null;
  const a = leiCasarArtigo(m[1].replace(/^\s+/, ""));
  if (!a) return null;
  return { num: leiNumNormal(a[1]), rotulo: a[0].trim().replace(/\s*[-–—:]?\s*$/, "").replace(/([^.])$/, "$1.") };
}
function leiNumerosVivos(linhas) {
  const vivos = new Set();
  const posicoes = [];
  linhas.forEach((x, i) => {
    const a = leiCasarArtigo(leiTirarTachado(x, true).replace(/^\s+/, ""));
    if (a) { vivos.add(leiNumNormal(a[1])); posicoes.push({ i, ord: leiNumOrdem(a[1]) }); }
  });
  vivos.posicoes = posicoes;
  return vivos;
}
/* ONDE o cabeçalho revogado deve ficar: no lugar, se cabe na sequência dos artigos vivos; senão, antes do primeiro
 * artigo vivo de número maior (LC 15/2009: os 478–491 riscados vêm antes da redação nova do 478–485 — o 486–491
 * revogados vão para antes do Art. 492). Devolve a linha (índice) de destino, ou -1 = fica onde está. */
function leiDestinoDoRevogado(vivos, i, num) {
  const ord = leiNumOrdem(num);
  const P = vivos.posicoes || [];
  let ant = null, prox = null;
  P.forEach((p) => { if (p.i < i) ant = p; else if (!prox && p.i > i) prox = p; });
  if ((!ant || ant.ord < ord) && (!prox || prox.ord > ord)) return -1;
  const alvo = P.filter((p) => p.ord > ord)[0];
  return alvo ? alvo.i : -1;
}
/* a linha depois de tirar o riscado, com o cabeçalho de volta (e a nota "(Revogado pela …)" que já houver) */
function leiTirarTachadoComCabecalho(linha, rotulo) {
  const resto = leiTirarTachado(linha, true).trim();
  /* "(~~Revogado pela …)": o parêntese de abertura foi junto com o risco */
  if (/^\(?\s*revogad/i.test(resto)) return rotulo + " " + (resto[0] === "(" ? resto : "(" + resto);
  return rotulo + " (Revogado)" + (resto ? " " + resto : "");
}

/* os itens da revisão: cada corrida de linhas com trecho riscado (linhas em branco no meio não a quebram) */
function leiAcharTachados(linhas) {
  const vivos = leiNumerosVivos(linhas);
  const marcadas = [];
  linhas.forEach((x, i) => {
    const m = String(x).match(LEI_RE_TCH_G);
    if (m) marcadas.push({ i, n: m.length, inteira: !leiTirarTachado(x, true).trim(), ident: leiLinhaSoIdentificadorRiscado(linhas, i) });
  });
  const corridas = [];
  marcadas.forEach((mk) => {
    const ult = corridas[corridas.length - 1];
    /* só junta se TUDO entre as duas é branco (as células de uma tabela riscada vêm separadas por várias linhas em branco) */
    const gapVazio = ult && linhas.slice(ult[ult.length - 1].i + 1, mk.i).every((x) => !String(x).trim());
    /* uma corrida é toda de identificadores (mantidos) ou toda de texto riscado: as duas coisas não se misturam */
    if (ult && gapVazio && ult[ult.length - 1].ident === mk.ident) ult.push(mk); else corridas.push([mk]);
  });
  const trilha = (s) => String(s).replace(/\s+/g, " ").trim();
  return corridas.map((c) => {
    const nums = c.map((x) => x.i + 1);
    const inteiras = c.filter((x) => x.inteira).length;
    const janela = linhas.slice(c[c.length - 1].i + 1, c[c.length - 1].i + 6).filter((x) => String(x).trim()).slice(0, 3).join(" ");
    const proprio = c.map((x) => leiTirarTachado(linhas[x.i], false)).join(" ") + " " + c.map((x) => leiTirarTachado(linhas[x.i], true)).join(" ");
    const ident = c[0].ident;
    /* (19.161.0) começa por um artigo que segue vivo mais abaixo: é a redação ANTIGA dele, mesmo longa (o 42-A do
     * Estatuto da Cidade, 12 linhas riscadas, era descrito como "tabela inteira tachada") */
    const h0 = ident ? null : leiCabecalhoRiscado(linhas[c[0].i]);
    const tipo = ident ? "identificador"
      : h0 && vivos.has(h0.num) ? "substituido"
      : c.length >= 8 && inteiras >= c.length * 0.8 ? "tabela"
      : /Reda[çc][ãa]o\s+dada|Inclu[íi]d[oa]|Nova\s+reda/i.test(proprio + " " + janela) ? "substituido"
      : /Revogad/i.test(proprio + " " + janela) ? "revogado" : "outro";
    const primeira = linhas[c[0].i];
    /* a prévia CENTRADA no primeiro trecho riscado: numa linha longa o começo escondia o que ia sair */
    const ini = trilha(primeira.slice(0, primeira.indexOf("~~")).replace(/~~/g, "")).length;
    const previa = (s) => {
      const x = trilha(s);
      if (x.length <= 160) return x;
      const a = Math.max(0, ini - 40);
      return (a ? "…" : "") + x.slice(a, a + 150) + (a + 150 < x.length ? "…" : "");
    };
    /* os artigos revogados inteiros desta corrida: linha → "Art. 72." (o cabeçalho fica) */
    const cabecalhos = {}, mover = {};
    if (!ident) c.forEach((x) => {
      const h = leiCabecalhoRiscado(linhas[x.i]);
      if (!h || vivos.has(h.num)) return;
      cabecalhos[x.i + 1] = h.rotulo;
      const d = leiDestinoDoRevogado(vivos, x.i, h.num);
      if (d >= 0) mover[x.i + 1] = d + 1;
    });
    const cab1 = cabecalhos[c[0].i + 1];
    return { id: "tch:" + (c[0].i + 1), grupo: "tachado", linhas: nums, ocorrencias: c.reduce((a, x) => a + x.n, 0), tipo, mantido: ident, cabecalhos, mover,
      antes: previa(leiTirarTachado(primeira, false)), depois: previa(cab1 ? leiTirarTachadoComCabecalho(primeira, cab1) : leiTirarTachado(primeira, true)) };
  });
}

/* Só o que a linha ganha se for um cabeçalho de artigo escrito de um jeito
 * que o leitor não reconhece. Devolve a linha corrigida, ou null. */
function leiGrafiaDaLinha(linha, opc) {
  let s = String(linha);
  const orig = s;
  /* citação de lei alteradora: “ Art. 162 [...]  (na atualização "só alterações" as
   * aspas ficam: são o que separa o artigo citado do artigo da própria lei) */
  if (!(opc && opc.manterAspas)) s = s.replace(/^(\s*)[“”"«»]+\s*(?=Art(?:\.|igo)?\s*\d)/i, "$1");
  /* "Art . 382" */
  s = s.replace(/^(\s*)(Art)\s+\.\s*(?=\d)/i, "$1$2. ");
  /* "Art. 356. A - texto"  =>  "Art. 356-A. texto" */
  s = s.replace(/^(\s*)Art(?:\.|igo)?\s*(\d{1,4})\s*([ºo°ª]?)(?:\.\s*|\s+)([A-Z])\s*[-–—]\s*(?=\S)/,
    (m0, ini, n, ord, letra) => ini + "Art. " + n + ord + "-" + letra + ". ");
  /* (19.220.0) "§ 1º A. A alíquota efetiva…" => "§ 1º-A. A alíquota efetiva…": o § com letra escrito com ESPAÇO (LC
   * 123/2006, art. 18) era lido como um segundo § 1º, e a conferência dos repetidos sugeria ficar com o outro — o
   * § 1º-A (a fórmula da alíquota efetiva) sumiria. Só com o ponto ou o travessão logo depois da letra: "§ 1º A empresa
   * …" é o § 1º começando pelo artigo "A", e não muda. */
  s = s.replace(/^(\s*)(§+)\s*(\d{1,3})\s*([ºo°]?)\s+([A-Z])\s*(?:\.|[-–—])\s+(?=\S)/,
    (m0, ini, p, n, ord, letra) => ini + p + " " + n + ord + "-" + letra + ". ");
  /* (v19.23.0) "A N E X O I I" => "ANEXO II" */
  s = s.replace(LEI_RE_ANEXO_ESPACADO, (m0, ini, num) => ini + "ANEXO " + num.replace(/\s+/g, ""));
  /* "Parágra único" */
  s = s.replace(/^(\s*)Par[áa]gra\s+([úu]nico)/i, "$1Parágrafo $2");
  /* (v19.1.0) "Art. 3 49 – …" => "Art. 349 – …": o número PARTIDO por quem converteu o PDF (cada pedaço de texto
   * virou uma palavra). Na LC 15/2009 de Caruaru foram ~30 artigos lidos como "Art. 3"/"Art. 4" — numeração fora de
   * sequência e grupos falsos de repetidos (Art. 3º ×8). Só no cabeçalho, com o fecho do número logo depois
   * (º . – : ou fim) e no máximo 4 algarismos: "Art. 12 e 13" e remissões no meio da frase não mudam. */
  s = s.replace(/^(\s*)Art(?:\.|igo)?\s*(\d{1,3}) (\d{1,3})(?=\s*[ºo°ª]|\s*[.\-–—:](?:\s|$)|\s*$)/i,
    (m0, ini, a, b) => ((a + b).length <= 4 ? ini + "Art. " + a + b : m0));
  return s === orig ? null : s;
}

/* (19.228.0) O SUMÁRIO DO PDF. A Resolução CGIBS nº 6/2026 (252 páginas) abre com 560 linhas de sumário — "LIVRO I -
 * DAS NORMAS COMUNS ......... 6", "ANEXO V - BENS FABRICADOS NA ZFM ......" —, e o leitor as tomava pela lei: LIVRO I
 * três vezes, cinco anexos falsos, e o último deles ("ANEXO V") engolia o preâmbulo verdadeiro até o Art. 1º. O sumário é
 * a CORRIDA de linhas com pontilhado de índice (8 ou mais, com no máximo 4 linhas sem pontilhado entre elas: a entrada
 * que quebrou, o número da página), a partir do título "SUMÁRIO"/"ÍNDICE" logo antes. Sem o título, só vale se vier
 * antes do primeiro artigo (pontilhado dentro de anexo é formulário, não índice). Devolve as linhas (1..) ou null. */
const LEI_RE_SUMARIO_TIT = /^[\s*#>_-]*(?:SUM[ÁA]RIO|[ÍI]NDICE(?:\s+(?:SISTEM[ÁA]TICO|REMISSIVO|GERAL))?)\s*:?\s*$/i;
const LEI_RE_SUMARIO_LIDER = /(?:\.\s?){5,}\s*\d{0,4}\s*$|…{2,}\s*\d{0,4}\s*$/;
/* (19.233.0) a linha de índice que é um TÍTULO de divisão (ou de anexo), com ou sem a referência dos artigos no fim */
const LEI_RE_INDICE_DIVISAO = /^[\s*#>_-]*(?:LIVRO|PARTE|T[ÍI]TULO|CAP[ÍI]TULO|SE[ÇC][ÃA]O|SUBSE[ÇC][ÃA]O|ANEXO)\b/i;
/* a chave de um título para comparar o índice com o corpo: sem a referência dos artigos ("Art. 3° ao 5°"), sem o
 * pontilhado e o número da página, sem acento, pontuação e caixa */
function leiChaveTituloIndice(s) {
  return leiTxtChave(String(s || "").replace(/\s*\bArts?\.?\s*\d[\s\S]*$/i, "").replace(/(?:\.\s?){3,}[\s\S]*$/, "").replace(/…+[\s\S]*$/, "")
    .replace(/\s+\d{1,4}\s*$/, "")).replace(/[^a-z0-9]+/g, " ").trim();
}
/* (19.233.0) O ÍNDICE SEM PONTILHADO. A Lei 5.900/1996 salva do LegisWeb abre com o "ÍNDICE REMISSIVO": 44 linhas como
 * "CAPÍTULO III - DA NÃO INCIDÊNCIA… Art. 3° ao 5°" e, no fim, "ANEXO I …" e "ANEXO II …" — sem pontilhado nem número
 * de página, o detector do sumário do PDF não o via, e a lei ganhava 17 capítulos a mais. O índice é a CORRIDA de 6 ou
 * mais linhas de título de divisão (ou de anexo), ANTES do primeiro artigo, cujos títulos REAPARECEM no corpo da lei (60%
 * ou mais deles): é essa confirmação que separa o índice do começo verdadeiro de uma lei ("TÍTULO I" / "CAPÍTULO I" /
 * "Art. 1º"), que não se repete. O título "ÍNDICE"/"SUMÁRIO" logo antes vai junto. */
function leiAcharIndicePorTitulos(L) {
  const primeiroArt = L.findIndex((x) => /^[\s>*]*Art(?:igo)?\.?\s*\d/.test(String(x || "")));
  if (primeiroArt < 0) return null;
  let melhor = null, ini = -1, fim = -1, n = 0, outras = 0, brancas = 0;
  const fecha = () => { if (n >= 6 && n >= (n + outras) * 0.8 && (!melhor || n > melhor.n)) melhor = { ini, fim, n }; ini = -1; n = 0; outras = 0; brancas = 0; };
  for (let i = 0; i < primeiroArt; i++) {
    const s = String(L[i] == null ? "" : L[i]);
    if (!s.trim()) { if (ini >= 0 && ++brancas > 2) fecha(); continue; }
    if (LEI_RE_INDICE_DIVISAO.test(s)) { if (ini < 0) ini = i; fim = i; n++; brancas = 0; }
    else if (ini >= 0) {
      /* a linha que não é título só continua o índice se for o pedaço de uma entrada quebrada: curta e com outro título
       * logo depois. O preâmbulo ("O Governador do Estado…", "Faz saber…") encerra o índice — sem isto, o primeiro
       * capítulo do corpo entrava no índice quando o preâmbulo era curto */
      let j = i + 1;
      while (j < primeiroArt && !String(L[j] == null ? "" : L[j]).trim()) j++;
      if (s.trim().length <= 80 && j < primeiroArt && LEI_RE_INDICE_DIVISAO.test(String(L[j]))) outras++;
      else fecha();
    }
  }
  fecha();
  if (!melhor) return null;
  /* a confirmação: os títulos do índice no corpo (o título sozinho, ou "CAPÍTULO I" + o nome na linha de baixo) */
  const corpo = new Set();
  for (let i = melhor.fim + 1; i < L.length; i++) {
    const s = String(L[i] || "");
    if (!LEI_RE_INDICE_DIVISAO.test(s)) continue;
    corpo.add(leiChaveTituloIndice(s));
    let j = i + 1;
    while (j < L.length && !String(L[j] || "").trim()) j++;
    if (j < L.length) corpo.add(leiChaveTituloIndice(s + " " + L[j]));
  }
  const entradas = [];
  for (let i = melhor.ini; i <= melhor.fim; i++) if (LEI_RE_INDICE_DIVISAO.test(String(L[i] || ""))) entradas.push(leiChaveTituloIndice(L[i]));
  const achadas = entradas.filter((k) => k && corpo.has(k)).length;
  if (achadas < entradas.length * 0.6) return null;
  let a = melhor.ini, titulo = false;
  for (let i = melhor.ini - 1, vistas = 0; i >= 0 && vistas < 3; i--) {
    if (!String(L[i]).trim()) continue;
    vistas++;
    if (LEI_RE_SUMARIO_TIT.test(L[i])) { a = i; titulo = true; break; }
  }
  const out = [];
  for (let i = a; i <= melhor.fim; i++) out.push(i + 1);
  return { ini: a + 1, fim: melhor.fim + 1, linhas: out, entradas: entradas.length, titulo, confirmadas: achadas, porTitulos: true };
}
function leiAcharSumario(linhas) {
  const pontilhado = leiAcharSumarioPontilhado(linhas);
  if (pontilhado) return pontilhado;
  try { return leiAcharIndicePorTitulos(linhas || []); } catch (e) { return null; }
}
function leiAcharSumarioPontilhado(linhas) {
  const L = linhas || [];
  let melhor = null, ini = -1, fim = -1, n = 0, gap = 0;
  const fecha = () => { if (n >= 8 && (!melhor || n > melhor.n)) melhor = { ini, fim, n }; ini = -1; n = 0; gap = 0; };
  for (let i = 0; i < L.length; i++) {
    const s = String(L[i] == null ? "" : L[i]);
    if (!s.trim()) continue;
    if (LEI_RE_SUMARIO_LIDER.test(s)) { if (ini < 0) ini = i; fim = i; n++; gap = 0; }
    else if (ini >= 0) { gap++; if (gap > 4) fecha(); }
  }
  fecha();
  if (!melhor) return null;
  let a = melhor.ini, titulo = false;
  for (let i = melhor.ini - 1, vistas = 0; i >= 0 && vistas < 6; i--) {
    if (!String(L[i]).trim()) continue;
    vistas++;
    if (LEI_RE_SUMARIO_TIT.test(L[i])) { a = i; titulo = true; break; }
  }
  if (!titulo) {
    const primeiroArt = L.findIndex((x) => /^[\s>*]*Art(?:igo)?\.?\s*\d/.test(String(x || "")) && !LEI_RE_SUMARIO_LIDER.test(String(x)));
    if (primeiroArt >= 0 && primeiroArt < melhor.fim) return null;
  }
  const out = [];
  for (let i = a; i <= melhor.fim; i++) out.push(i + 1);
  return { ini: a + 1, fim: melhor.fim + 1, linhas: out, entradas: melhor.n, titulo };
}

/* (19.228.0) A LINHA PARTIDA PELO PDF. Cada linha da página virava um parágrafo: "Art. 1º O Imposto … entre Estados,
 * Distrito" / "Federal e Municípios, de que trata…" — o leitor mostrava a frase cortada em três. Junta-se à linha de cima
 * a linha que CONTINUA a frase: a de cima é longa (60% da largura típica do texto — linha curta é fim de parágrafo,
 * título ou célula de tabela) e não termina como termina um parágrafo (. ; : ! ? “; e” “; ou” ou parêntese), e a de
 * baixo não começa um dispositivo (Art., §, Parágrafo único, inciso, alínea, item, divisão, anexo, nota de redação).
 * Nunca dentro de anexo (tabela) nem de bloco de alteração. Só se propõe quando o texto é mesmo partido (20 ou mais
 * junções e 5% das linhas): colagem do Planalto, com um parágrafo por linha, não é tocada. */
function leiFimDeParagrafo(s, minLarg) {
  const x = String(s || "").trim();
  if (x.length < minLarg) return true;
  /* a abreviação no fim da linha não fecha a frase: "(Art." / "12, § 4º, da LC…)", "nos termos do art." / "26;" */
  if (/(?:\b(?:arts?|incs?|al|fls?|p)\.|\bn[º°o]\.?|§)$/i.test(x)) return false;
  /* a palavra partida com hífen ("NFS-" / "e", "(Cide-" / "Combustíveis)") continua */
  if (/[A-Za-zÀ-ú]-$/.test(x)) return false;
  if (/[.;:!?…]["”'»\]]*$/.test(x) || /\)$/.test(x) || /[-–—]$/.test(x)) return true;
  if (/[;,]\s+(?:e|ou)$/i.test(x)) return true;
  if (LEI_RE_DIVISAO.test(x) || (x === x.toUpperCase() && /[A-ZÀ-Ú]{3}/.test(x))) return true;
  return false;
}
function leiComecaDispositivo(s) {
  const x = String(s || "").trim();
  /* (19.284.0) "art. 105, e em relação…" com minúscula é o fim da frase de cima que o PDF partiu: dispositivo começa
   * com "Art." maiúsculo */
  if (/^[>*]*\s*(?:Art(?:igo)?\.?\s*\d|§|Par[áa]grafo\s+[úu]nico)/i.test(x) && !/^[>*]*\s*a/.test(x)) return true;
  if (/^[IVXLCDM]{1,7}\s*[-–—.)]\s/.test(x) || /^[a-z]\)\s/.test(x) || /^\d{1,3}[.)]\s/.test(x)) return true;
  if (/^\(?\s*(?:reda[çc][ãa]o\s+dada|inclu[íi]d[oa]|revogad[oa]|vide\b|vig[êe]ncia|produ[çc][ãa]o\s+de\s+efeito)/i.test(x)) return true;
  if (LEI_RE_DIVISAO.test(x) || leiEhTituloDeAnexo(x)) return true;
  if (x === x.toUpperCase() && /[A-ZÀ-Ú]{4}/.test(x) && x.length <= 120) return true;
  return false;
}
const LEI_RE_FIM_CONECTIVO = /\s(?:d[oa]s?|n[oa]s?|[oa]s?|aos?|pel[oa]s?|e|ou|com|em|de|referid[oa]s?\s+n[oa]s?)\s*$/i;
/* sai(k): a linha vai sair (cabeçalho, número de página, sumário) — pula-se, sem cortar a frase;
 * corta(k): anexo ou bloco de alteração — nada se junta através dela */
/* jaJunta(k): a linha já vai para cima por outra sugestão (remissão): não se propõe de novo, mas o fim DELA é o fim do
 * parágrafo para a linha de baixo ("… disposto no" / "art. 271." / "§ 1º As pessoas…": o § 1º é parágrafo novo) */
/* regiao(k): (19.284.0) a citação entre aspas a que a linha pertence (null = fora). A citação do PDF também vem partida
 * ("“Art. 617. Este Regulamento entra em vigor e produz efeitos na data da sua" / "publicação, exceto:"): junta-se
 * DENTRO da mesma citação, nunca através da borda dela */
function leiAcharQuebras(efetiva, sai, corta, jaJunta, regiao) {
  const vivas = [];
  efetiva.forEach((x, k) => { if (!sai(k) && !corta(k) && String(x).trim()) vivas.push(String(x).trim().length); });
  if (!vivas.length) return [];
  vivas.sort((a, b) => a - b);
  const p90 = vivas[Math.floor(vivas.length * 0.9)];
  const minLarg = Math.max(40, Math.round(p90 * 0.6));
  const pares = [];
  let prev = -1, brancos = 0, comBranco = 0;
  efetiva.forEach((x, k) => {
    const s = String(x == null ? "" : x);
    if (sai(k)) return;
    if (corta(k)) { prev = -1; return; }
    if (!s.trim()) { brancos++; return; }
    if (jaJunta && jaJunta(k)) { prev = k; brancos = 0; return; }
    const cima = prev >= 0 ? String(efetiva[prev] || "").trim() : "";
    const st = s.trim();
    /* "… nos termos do" / "§ 2º do art. 27.", "… serão tratadas no" / "Livro II.", "… da RFB e do" / "CGIBS.": depois de
     * preposição ou artigo, o que começa a linha é remissão, não dispositivo novo ("Art." fica com a remissão de sempre) */
    const depoisDeConectivo = LEI_RE_FIM_CONECTIVO.test(" " + cima) && !/^[>*]*\s*Art/i.test(st);
    /* "…;" / "ou" — o "e"/"ou" do fim do inciso que caiu sozinho na linha de baixo */
    const soConjuncao = /^(?:e|ou)$/i.test(st) && /;$/.test(cima);
    /* "… operações anteriores." / "(Art. 51 da LC 214/2025)" — a referência ao dispositivo da lei-base, sozinha */
    const notaDeArtigo = /^\(\s*Arts?\.\s*\d[^()]*\)\s*[.;,]?$/i.test(st) && cima && !LEI_RE_DIVISAO.test(cima) && cima !== cima.toUpperCase();
    const mesmaRegiao = !regiao || prev < 0 || regiao(prev) === regiao(k);
    if (prev >= 0 && brancos <= 2 && mesmaRegiao && (soConjuncao || notaDeArtigo
      || (!leiFimDeParagrafo(cima, minLarg) && (!leiComecaDispositivo(s) || depoisDeConectivo)))) { pares.push([prev + 1, k + 1]); if (brancos > 0) comBranco++; }
    prev = k; brancos = 0;
  });
  /* (19.284.0) o texto CURTO do PDF (a Resolução CGIBS 13/2026: uma página, 2 artigos) nunca chegava a 20 junções. O PDF
   * convertido tem a marca dele: UMA LINHA EM BRANCO entre cada linha da página. Com essa marca (em 80% das junções),
   * pelo menos 4 junções e 1 linha em cada 5 partida também é PDF partido. A lei curta colada à mão, sem a marca,
   * continua como estava. */
  const pdfCurto = pares.length >= 4 && pares.length >= vivas.length * 0.2 && comBranco >= pares.length * 0.8;
  return (pares.length >= 20 && pares.length >= vivas.length * 0.05) || pdfCurto ? pares : [];
}

function leiPreprocessar(texto, opc) {
  const linhas = String(texto == null ? "" : texto).replace(/\r\n?/g, "\n").split("\n");
  const sem0 = linhas.map((x) => x.replace(LEI_RE_INVISIVEIS, ""));
  /* OS TRECHOS RISCADOS (~~…~~, ver leiMarcarTachado): as outras limpezas analisam o texto COMO FICARIA sem eles */
  const tachados = leiAcharTachados(linhas);
  const mantidas = {};
  tachados.forEach((it) => { if (it.mantido) it.linhas.forEach((ln) => { mantidas[ln] = true; }); });
  const sem = tachados.length ? sem0.map((x, i) => (x.indexOf("~~") >= 0 ? leiTirarTachado(x, !mantidas[i + 1]) : x)) : sem0;
  const mudancas = [];
  /* OS BLOCOS DE ALTERAÇÃO NÃO SE LIMPAM. O fechamento "...... ” (NR)" repetido não é rodapé de página, a aspa de
   * “Art. 9º ...... é o que marca o artigo citado, e essa linha não é frase quebrada: as três limpezas as
   * destruíam (na LC 214: 326 linhas, 72 aspas e 32 colagens). O texto fica como veio. */
  const cit = leiLerCitacoes(sem);
  const protegidas = cit.citadas;
  /* (19.228.0) o sumário do PDF: sai inteiro, e nenhuma outra análise o lê (anexo, página, cabeçalho, remissão) */
  const sumario = leiAcharSumario(sem);
  const noSumario = {};
  if (sumario) sumario.linhas.forEach((ln) => { noSumario[ln] = true; });
  const trilha = (s) => String(s).replace(/\s+/g, " ").trim(); const cola = (s, n) => { const x = trilha(s); if (x.length <= n) return x; const c = x.slice(-n); const i = c.indexOf(" "); return i >= 0 && i < 24 ? c.slice(i + 1) : c; };

  /* 1a. caracteres invisíveis (hífen opcional, espaço de largura zero…) */
  const inv = [];
  linhas.forEach((x, i) => { if (x !== sem0[i]) inv.push(i + 1); });
  if (inv.length) {
    mudancas.push({ id: "inv", grupo: "invisiveis", linhas: inv, ocorrencias: inv.length,
      antes: trilha(linhas[inv[0] - 1]).slice(0, 120), depois: trilha(sem0[inv[0] - 1]).slice(0, 120) });
  }
  /* os identificadores (mantido:true) NUNCA entram em \`mudancas\`: nada que se marque em \`decisoes\` chega a eles.
   * Ficam à parte, em \`identificadores\`, só para a tela mostrar o que foi poupado e por quê. */
  const identificadores = [];
  tachados.forEach((it) => { if (it.mantido) identificadores.push(it); else mudancas.push(it); });

  /* AS LINHAS DE UM ANEXO são tabela: o cabeçalho de uma tabela se repete de propósito (na LC 214, "Receita
   * Bruta em 12 Meses" aparece 8 vezes, uma por anexo do Simples). Tomá-lo por cabeçalho de página e sugerir
   * apagar estraga o anexo. Vale o mesmo critério dos anexos mais abaixo: do título do anexo até o próximo
   * artigo. Na atualização por lei alteradora (semAnexos) os anexos não são separados, e nada disto vale. */
  const emAnexo = {};
  if (!(opc && opc.semAnexos)) {
    let dentroAx = false;
    sem.forEach((x, i) => {
      if (protegidas.has(i + 1) || noSumario[i + 1]) return;
      if (leiEhTituloDeAnexo(x)) dentroAx = true;
      else if (dentroAx && LEI_RE_ARTIGO.test(x) && /^[\s>*]*Art/.test(x)) dentroAx = false;
      if (dentroAx) emAnexo[i + 1] = true;
    });
  }

  /* 1b. NÚMEROS DE PÁGINA, ACHADOS PRIMEIRO (v19.23.0): são a âncora do cabeçalho.
   * Clara ("Página 3 de 296") ou solta ("177") em SEQUÊNCIA +1 com 5 ou mais — fora dos anexos, como sempre (um número
   * de item de tabela não é número de página: na LC 214 eram 445 linhas). Os de dentro dos anexos vêm em 1d, pelo
   * lugar que ocupam junto do rodapé. */
  const pag = [];
  sem.forEach((x, i) => { if (!emAnexo[i + 1] && !noSumario[i + 1] && LEI_RE_PAGINA_CLARA.test(x)) pag.push(i + 1); });
  let cadeia = [];
  let ultimaCadeia = null;   /* (19.236.0) a última sequência aceita: os anexos podem continuá-la */
  /* (19.236.0) o número DENTRO do sumário conta para a sequência ("1" na capa, "2"…"5" nas páginas do sumário, "6" no
   * corpo — Resolução CGIBS 6), mas não entra na lista: sai junto com o sumário */
  const fechaCadeia = () => {
    if (cadeia.length >= 5) { cadeia.forEach((c) => { if (!c.noSum) pag.push(c.ln); }); ultimaCadeia = cadeia; }
    cadeia = [];
  };
  sem.forEach((x, i) => {
    const m = x.match(LEI_RE_PAGINA_SOLTA);
    if (!m || emAnexo[i + 1]) return;
    const v = Number(m[1]);
    if (noSumario[i + 1]) {
      if (cadeia.length && v === cadeia[cadeia.length - 1].v + 1) cadeia.push({ v, ln: i + 1, noSum: true });
      return;
    }
    if (cadeia.length && v === cadeia[cadeia.length - 1].v + 1) cadeia.push({ v, ln: i + 1 });
    else { fechaCadeia(); cadeia = [{ v, ln: i + 1 }]; }
  });
  fechaCadeia();
  /* (19.236.0) A NUMERAÇÃO QUE CONTINUA NOS ANEXOS, SEM RODAPÉ. Na Resolução CGIBS 6 o corpo termina na página 205 e
   * os anexos vão de 206 a 252 — só o número, sem cabeçalho para servir de posição (1d). Aceita só o que CONTINUA a
   * sequência do corpo (+1, sem pular), dentro dos anexos, cada número a uma distância de página (até 3 vezes o
   * espaço típico entre as páginas do corpo, e não colado ao anterior): a numeração de uma tabela começa em 1 e anda de linha em linha. */
  const pagAnexoSeq = [];
  if (ultimaCadeia && ultimaCadeia.length >= 10) {
    const fora = ultimaCadeia.filter((c) => !c.noSum);
    const gaps = fora.slice(1).map((c, q) => c.ln - fora[q].ln).sort((a, b) => a - b);
    const tipico = gaps[gaps.length >> 1] || 0;
    let esperado = ultimaCadeia[ultimaCadeia.length - 1].v + 1;
    let ultLn = ultimaCadeia[ultimaCadeia.length - 1].ln;
    if (tipico >= 10) {
      for (let i = ultLn; i < sem.length; i++) {
        if (!emAnexo[i + 1]) continue;
        const m = sem[i].match(LEI_RE_PAGINA_SOLTA);
        if (!m || Number(m[1]) !== esperado) continue;
        const d = i + 1 - ultLn;
        if (d < Math.min(8, tipico / 3)) continue;   /* a última página de uma tabela pode ser curta (241: 20 linhas) */
        if (d > tipico * 3) break;
        pagAnexoSeq.push(i + 1); esperado++; ultLn = i + 1;
      }
    }
  }
  const ancoras = Array.from(new Set(pag)).sort((a, b) => a - b);

  /* 1c. cabeçalho e rodapé repetidos a cada página.
   * (v19.23.0) O DETECTOR ACERTAVA 1 EM 102 na LC 15/2009 de Caruaru: tomava por cabeçalho toda linha repetida e
   * espaçada — títulos de seção ("DAS DISPOSIÇÕES GERAIS" ×16), pedaços de nota partida pela quebra de linha
   * ("Complementar nº 018, de 09 de outubro de 2009)" ×21), frases que a lei repete e linhas de tabela. Aceitar
   * apagava títulos e cortava as notas ao meio. Agora:
   *  · com números de página no texto, cabeçalho/rodapé é a linha que mora JUNTO deles, página após página (60%
   *    das vezes a até 6 linhas de um número de página) — e então sai em todo lugar, também dentro dos anexos;
   *  · sem números de página, a regra de antes (fora dos anexos, espaçada) mais espaçamento REGULAR;
   *  · nunca um pedaço de frase (começa em minúscula, "018, de…", ou fecha um parêntese que não abriu). */
  const ondeEsta = {};
  sem.forEach((x, i) => {
    if (protegidas.has(i + 1) || noSumario[i + 1]) return;
    const k = trilha(x);
    if (k.length < 20) return;
    (ondeEsta[k] = ondeEsta[k] || []).push(i + 1);
  });
  const remover = {};                 /* linha (1..) já destinada a sair */
  if (sumario) {
    sumario.linhas.forEach((ln) => { remover[ln] = true; });
    const vistas = sumario.linhas.filter((ln) => String(sem[ln - 1]).trim());
    mudancas.push({ id: "sum", grupo: "sumario", linhas: sumario.linhas, ocorrencias: sumario.entradas, ini: sumario.ini, fim: sumario.fim,
      antes: vistas.slice(0, 3).map((ln) => trilha(sem[ln - 1]).replace(/(?:\.\s?){5,}/g, " … ").slice(0, 80)).join(" · "), depois: "" });
  }
  const comAncoras = ancoras.length >= 5;
  const posicoesDoNumero = [];   /* {linhas do cabeçalho/rodapé, d: distância até o número de página} */
  const aceitos = {};
  let n = 0;
  const pertoDe = (ancs) => (ln) => {
    let lo = 0, hi = ancs.length - 1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (ancs[mid] < ln) lo = mid + 1; else hi = mid - 1; }
    const d1 = lo < ancs.length ? Math.abs(ancs[lo] - ln) : Infinity;
    const d2 = lo > 0 ? Math.abs(ancs[lo - 1] - ln) : Infinity;
    return Math.min(d1, d2) <= 6;
  };
  /* uma passada de aceitar cabeçalhos com as âncoras dadas (com âncoras) ou pela regularidade (sem) */
  /* soFora: na primeira passada só há números de página FORA dos anexos — a proporção conta só as ocorrências de fora
   * (na LC 15/2009, 120 das 296 vezes do rodapé estão nas páginas de tabela: contadas, derrubavam um rodapé de verdade) */
  const passada = (ancs, soFora) => Object.keys(ondeEsta).forEach((k) => {
    if (aceitos[k]) return;
    const todas = ondeEsta[k];
    if (leiLinhaEstrutural(k) || leiLinhaDeConteudo(k)) return;
    if (LEI_RE_LINHA_PENA.test(k)) return;                /* a pena de um crime, repetida em vários */
    if (LEI_RE_SINAL_CONTEUDO.test(k)) return;            /* (19.232.0) a multa, o percentual, o valor: é lei */
    if (/^[\d\s.,;:()\-–—/%R$]+$/.test(k)) return;       /* linha de tabela, só números */
    if (leiPedacoDeFrase(k)) return;
    /* o NOME de uma divisão: vem logo depois de "CAPÍTULO II"/"SEÇÃO I" SOZINHO (sem o nome na mesma linha) — mesmo que
     * caia no topo da página, é título. ("CAPÍTULO I DAS DISPOSIÇÕES GERAIS" já traz o nome: a linha de baixo pode ser rodapé.) */
    const depoisDeDivisao = todas.filter((ln) => {
      for (let q = ln - 2; q >= 0; q--) { const y = sem[q].trim(); if (y) return LEI_RE_DIVISAO.test(y) && /^[\s>*]*[A-Za-zÀ-ú]+\s+[IVXLCDM\d]+[ºo°ª]?\s*[-–—.:]?\s*$/.test(y); }
      return false;
    }).length;
    if (depoisDeDivisao >= todas.length / 2) return;
    let L;
    if (comAncoras) {
      const base = soFora ? todas.filter((ln) => !emAnexo[ln]) : todas;
      const perto = base.filter(pertoDe(ancs)).length;
      if (perto < 3 || perto < base.length * 0.6) return;
      L = todas;
      /* onde o número de página costuma ficar em relação a esta linha ("Prefeitura…" e, 2 linhas abaixo, "177") */
      const conta = {};
      todas.forEach((ln) => { ancs.forEach((a) => { const d = a - ln; if (Math.abs(d) <= 6) conta[d] = (conta[d] || 0) + 1; }); });
      const melhor = Object.keys(conta).sort((a, b) => conta[b] - conta[a])[0];
      if (melhor !== undefined && conta[melhor] >= perto * 0.6) posicoesDoNumero.push({ linhas: todas, d: Number(melhor) });
    } else {
      L = todas.filter((ln) => !emAnexo[ln]);
      if (L.length < 3) return;
      /* cabeçalho de página se repete ESPAÇADO e REGULAR; a mesma linha três vezes num trecho curto é linha de
       * tabela ou frase repetida de verdade, e a espalhada ao acaso pelo texto também é frase */
      const gaps = L.slice(1).map((ln, q) => ln - L[q]);
      const media = gaps.reduce((a, b) => a + b, 0) / gaps.length;
      if (media < 5) return;
      const dp = Math.sqrt(gaps.reduce((a, g) => a + (g - media) * (g - media), 0) / gaps.length);
      if (dp / media > 0.6) return;
    }
    aceitos[k] = true;
    L.forEach((ln) => { remover[ln] = true; });
    mudancas.push({ id: "cab:" + (n++), grupo: "cabecalho", linhas: L, ocorrencias: L.length,
      antes: k.slice(0, 160), depois: "" });
  });
  /* os números de página DENTRO DOS ANEXOS: o número solto que fica exatamente onde o número costuma ficar em relação
   * ao rodapé (na LC 15/2009 de Caruaru, 2 linhas abaixo do "Prefeitura…"). Pela posição, e não pela sequência: a
   * numeração de uma tabela (1, 2, 3…) chega aos mesmos números e não pode ser confundida. */
  /* (a continuação nos anexos, pagAnexoSeq, NÃO serve de âncora de cabeçalho: perto dela só há o cabeçalho da TABELA,
   * "ITEM NCM/SH DESCRIÇÃO COMERCIAL", que se repete em cada página e não pode sair — entra só no 1d) */
  const pagTodos = ancoras.slice();
  const numerosDosAnexos = () => posicoesDoNumero.forEach((p) => p.linhas.forEach((ln) => {
    const alvo = ln + p.d;
    if (emAnexo[alvo] && sem[alvo - 1] !== undefined && LEI_RE_PAGINA_SOLTA.test(sem[alvo - 1])) pagTodos.push(alvo);
  }));
  passada(ancoras, true);
  if (comAncoras) {
    /* SEGUNDA PASSADA: com os números de página dos anexos, o cabeçalho que só existe nas páginas de anexo
     * ("LEI COMPLEMENTAR Nº 015, 05 DE JANEIRO DE 2009", no topo de cada página das tabelas) também é achado */
    numerosDosAnexos();
    passada(Array.from(new Set(pagTodos)).sort((a, b) => a - b));
    numerosDosAnexos();
  }

  /* 1d. número de página: os de fora dos anexos (1b) e os de dentro (pela posição junto do rodapé) */
  const pagFim = Array.from(new Set(pagTodos.concat(pagAnexoSeq))).sort((a, b) => a - b).filter((ln) => !remover[ln]);
  if (pagFim.length) {
    pagFim.forEach((ln) => { remover[ln] = true; });
    mudancas.push({ id: "pag", grupo: "pagina", linhas: pagFim, ocorrencias: pagFim.length,
      antes: pagFim.slice(0, 4).map((ln) => trilha(sem[ln - 1])).join(" · "), depois: "" });
  }
  /* 1e. (v19.27.0) O RODAPÉ DA IMPRESSÃO DO NAVEGADOR: o endereço da página e o contador "9/20"
   * ("https://leis.org/municipais/pe/caruaru/lei/…-de-… 9/20", LC 95/2022). Muda de página para página só no contador,
   * então o detector de cabeçalho repetido não o via — e ficava colado no artigo seguinte (a remissão juntava o
   * "Art. 16. O art. 433-E…" da LC 95 a ele). Endereço + "N/M" com o mesmo M em pelo menos 2 linhas. */
  {
    const rod = {};
    sem.forEach((x, i) => {
      if (remover[i + 1] || protegidas.has(i + 1)) return;
      const m = String(x).match(/^\s*(?:https?:\/\/|www\.)\S.*?\s(\d{1,3})\s*\/\s*(\d{1,3})\s*$/);
      if (m && Number(m[1]) <= Number(m[2])) (rod[m[2]] = rod[m[2]] || []).push(i + 1);
    });
    Object.keys(rod).filter((tot) => rod[tot].length >= 2).forEach((tot) => {
      const L = rod[tot];
      L.forEach((ln) => { remover[ln] = true; });
      mudancas.push({ id: "cab:url" + tot, grupo: "cabecalho", linhas: L, ocorrencias: L.length, motivo: "endereco",
        antes: trilha(sem[L[0] - 1]).slice(0, 160), depois: "" });
    });
  }

  /* 2. cabeçalho de artigo escrito de um jeito que o leitor não reconhece.
   * Daqui em diante trabalha-se sobre a linha JÁ corrigida, para que a
   * checagem de remissão veja o mesmo texto que o leitor veria. */
  const efetiva = sem.slice();
  sem.forEach((x, i) => {
    if (remover[i + 1] || protegidas.has(i + 1)) return;
    const g = leiGrafiaDaLinha(x, opc);
    if (g === null) return;
    efetiva[i] = g;
    mudancas.push({ id: "gra:" + (i + 1), grupo: "grafia", linhas: [i + 1], manterAspas: !!(opc && opc.manterAspas),
      antes: trilha(x).slice(0, 160), depois: trilha(g).slice(0, 160) });
  });
  /* 2a. (v19.27.0) ARTIGO SEM O "Art.": na LC 15/2009 o Art. 210-A vem escrito "210-A. A reunião de processos…". O
   * leitor não via o artigo novo, os §§ 1º a 5º dele caíam dentro do Art. 210 (repetindo os do 210) e a conferência de
   * repetidos sugeria apagar os do 210-A. Só vale com sufixo de letra ("NNN-A.") seguido de maiúscula E com o número
   * base igual ao do artigo de cima — item numerado de tabela ("1. Comércio…") nunca casa. */
  {
    let base = null;
    efetiva.forEach((x, i) => {
      if (remover[i + 1] || protegidas.has(i + 1)) return;
      const a = leiCasarArtigo(x);
      if (a) { base = parseInt(leiNumNormal(a[1]), 10); return; }
      const m = x.match(/^(\s*)(\d{1,4})\s*-\s*([A-Z])\s*\.\s+(?=[A-ZÀ-Ú])/);
      if (!m || base === null || Number(m[2]) !== base) return;
      const g = m[1] + "Art. " + m[2] + "-" + m[3] + ". " + x.slice(m[0].length);
      efetiva[i] = g;
      mudancas.push({ id: "gra:" + (i + 1), grupo: "grafia", linhas: [i + 1], novo: g, motivo: "sem_art",
        antes: trilha(x).slice(0, 160), depois: trilha(g).slice(0, 160) });
    });
  }
  /* 2b. (v19.25.0) letras dobradas ou espaçadas pelo PDF — ver leiDesdobrarLetras */
  sem.forEach((x, i) => {
    if (remover[i + 1] || protegidas.has(i + 1) || efetiva[i] !== x) return;
    const g = leiDesdobrarLetras(x) || leiDesespacarNota(x);
    if (g === null) return;
    efetiva[i] = g;
    mudancas.push({ id: "let:" + (i + 1), grupo: "letras", linhas: [i + 1],
      antes: trilha(x).slice(0, 160), depois: trilha(g).slice(0, 160) });
  });

  /* 3. cabeçalho FALSO: remissão ou divisão que a quebra de linha pôs no
   * começo da linha. */
  const anteriorViva = (i) => {
    for (let j = i - 1; j >= 0; j--) if (!remover[j + 1] && efetiva[j].trim()) return j;
    return -1;
  };
  let ultimaOrdem = null;
  let listaAberta = null;   /* o último item de lista marcado ({j: linha, tipo: "livro"…}) */
  efetiva.forEach((x, i) => {
    if (remover[i + 1] || protegidas.has(i + 1)) return;
    const a = leiCasarArtigo(x);
    const d = !a && x.match(LEI_RE_DIVISAO);
    if (!a && !d) return;
    const j = anteriorViva(i);
    let falso = false, motivo = "";
    if (a && j >= 0) {
      const palavra = (x.match(/^[\s>*]*(art(?:igo)?)/i) || [])[1] || "";
      const minuscula = palavra === palavra.toLowerCase();
      const ord = leiNumOrdem(a[1]);
      /* só um número que VOLTA é suspeito: quem cola um recorte (1, 2, 3, 9,
       * 35…) tem saltos para frente de propósito. Compara o número BASE:
       * "31" depois de "31-A" ainda é a mesma altura da lei. */
      const cabe = ultimaOrdem === null
        || Math.floor(ord / 100) >= Math.floor(ultimaOrdem / 100);
      /* a linha de cima FECHOU a frase? Título de divisão, nome de capítulo em
       * maiúsculas e anexo também contam como fechados: depois deles vem artigo */
      const cima = efetiva[j].trim();
      /* "CAPÍTULO II" e, na linha de baixo, "Da Receita": o NOME da divisão
       * também não termina com ponto, e depois dele vem o artigo */
      const nomeDeDivisao = cima.length <= 90 && (() => {
        const jj = anteriorViva(j);
        return jj >= 0 && LEI_RE_DIVISAO.test(efetiva[jj].trim());
      })();
      const fechou = LEI_RE_FIM_FRASE.test(cima) || LEI_RE_DIVISAO.test(cima)
        || LEI_RE_ANEXO_MAIUSCULO.test(cima) || nomeDeDivisao
        || (cima === cima.toUpperCase() && cima.length <= 110);
      if (minuscula) { falso = true; motivo = "minuscula"; }
      else if (!fechou && !cabe) { falso = true; motivo = "sequencia"; }
    }
    /* (19.236.0) a linha de cima que FECHOU em ponto (ou numa nota entre parênteses) encerra o dispositivo: a divisão
     * que vem depois, terminada em vírgula, é um título longo partido pelo PDF ("Seção III - Do Transporte Coletivo de
     * Passageiros Rodoviário Intermunicipal e Interestadual," / "Ferroviário, Hidroviário…", na Resolução CGIBS 6),
     * não um item de lista — os itens vêm depois de ":" ou ";" */
    if (d && j >= 0 && /[;,]\s*$/.test(x) && !/[.)]\s*$/.test(efetiva[j])) { falso = true; motivo = "divisao"; }
    /* (v19.23.0) O ÚLTIMO ITEM DA MESMA LISTA termina em ponto: "LIVRO III – …;" (marcado) e, na linha seguinte,
     * "LIVRO IV – Estabelece as Disposições Gerais, Transitórias e Finais." — sem isto, o último item virava um
     * LIVRO de verdade, cortando o Art. 2º e pondo os artigos seguintes debaixo dele */
    if (d && !falso && j >= 0 && listaAberta && listaAberta.j === j && listaAberta.tipo === leiTipoDivisao(x)) { falso = true; motivo = "divisao_ultimo"; }
    listaAberta = falso && (motivo === "divisao" || motivo === "divisao_ultimo") ? { j: i, tipo: leiTipoDivisao(x) } : null;
    if (falso) {
      mudancas.push({ id: "rem:" + (i + 1), grupo: "remissao", linhas: [i + 1], motivo, ancora: j + 1,
        contexto: cola(efetiva[j], 110),
        antes: trilha(x).slice(0, 160),
        depois: cola(efetiva[j], 110) + " " + trilha(x).slice(0, 160) });
      return;
    }
    if (a) ultimaOrdem = leiNumOrdem(a[1]);
  });

  /* 4. anexos: cada "ANEXO X" vai até o próximo anexo ou o próximo artigo */
  const anx = [];
  const dentroAnx = {};
  /* (19.232.0) ANEXO VEM DEPOIS DOS ARTIGOS. Na Lei 5.900/1996 salva do LegisWeb, o índice do começo termina com "ANEXO I
   * …" e "ANEXO II …": lidos como anexo, o segundo engolia o preâmbulo ("O Governador do Estado… decreta") até o Art. 1º,
   * e os anexos de verdade apareciam "repetidos". O título de anexo ANTES do primeiro artigo é do índice: não vira anexo. */
  const primeiroArt = efetiva.findIndex((x, i) => !remover[i + 1] && LEI_RE_ARTIGO.test(x) && /^[\s>*]*Art/.test(x));
  efetiva.forEach((x, i) => {
    if (remover[i + 1] || protegidas.has(i + 1)) return;
    if (opc && opc.semAnexos) return;     /* lei que ALTERA: os anexos são lidos por leiAnexosDaAlteradora */
    if (primeiroArt >= 0 && i < primeiroArt) return;
    const m = x.match(LEI_RE_ANEXO_MAIUSCULO) || x.match(LEI_RE_ANEXO_SOZINHO) || (leiEhAnexoNomeado(x) ? [x] : null);
    if (m) anx.push(i);
  });
  anx.forEach((ini, k) => {
    let fim = efetiva.length - 1;
    for (let j = ini + 1; j < efetiva.length; j++) {
      if (remover[j + 1]) continue;
      if (k + 1 < anx.length && j === anx[k + 1]) { fim = j - 1; break; }
      if (LEI_RE_ARTIGO.test(efetiva[j]) && /^[\s>*]*Art/.test(efetiva[j])) { fim = j - 1; break; }
    }
    while (fim > ini && (remover[fim + 1] || !efetiva[fim].trim())) fim--;
    for (let q = ini; q <= fim; q++) dentroAnx[q + 1] = true;
    let titulo = trilha(efetiva[ini]);
    const prox = efetiva[ini + 1] !== undefined ? trilha(efetiva[ini + 1]) : "";
    if (prox && prox.length <= 110 && prox === prox.toUpperCase() && /[A-ZÀ-Ú]{3}/.test(prox)) titulo += " — " + prox;
    let tam = 0;
    for (let j = ini; j <= fim; j++) if (!remover[j + 1]) tam += efetiva[j].length;
    const anxMud = { id: "anx:" + (ini + 1), grupo: "anexo", linhas: [ini + 1, fim + 1],
      titulo: titulo.slice(0, 140), tamanho: tam, decisaoPadrao: "separar",
      antes: titulo.slice(0, 140), depois: "" };
    /* o anexo cujo corpo é só "(Revogado pela …)": continua sendo separado (nada se perde), mas marcado */
    const anxRev = leiRevogacaoDoAnexo(efetiva.slice(ini, fim + 1).filter((_, q) => !remover[ini + q + 1]));
    if (anxRev) anxMud.revogado = anxRev;
    mudancas.push(anxMud);
  });

  /* 5. (19.228.0) as linhas partidas pelo PDF (leiAcharQuebras): uma sugestão só, com todas as junções */
  {
    const remLinhas = {};
    mudancas.forEach((m) => { if (m.grupo === "remissao") remLinhas[m.linhas[0]] = true; });
    const regDe = {};
    (cit.regioes || []).forEach((r, ri) => { for (let q = r.ini; q <= r.fim; q++) if (protegidas.has(q + 1)) regDe[q] = ri; });
    const pares = leiAcharQuebras(efetiva, (k) => !!remover[k + 1],
      (k) => !!dentroAnx[k + 1] || !!emAnexo[k + 1], (k) => !!remLinhas[k + 1],
      (k) => (regDe[k] === undefined ? null : regDe[k]));
    if (pares.length) {
      const [a0, b0] = pares[0];
      mudancas.push({ id: "que", grupo: "quebra", linhas: pares.map((p) => p[1]), pares, ocorrencias: pares.length,
        antes: trilha(efetiva[a0 - 1]).slice(-80) + " ⏎ " + trilha(efetiva[b0 - 1]).slice(0, 80),
        depois: trilha(efetiva[a0 - 1]).slice(-80) + " " + trilha(efetiva[b0 - 1]).slice(0, 80) });
    }
  }

  /* (19.232.0) A REDE DE SEGURANÇA: sugestão que APAGA linha (cabeçalho, número de página, sumário) e alcança linha com
   * cara de texto de lei (LEI_RE_SINAL_CONTEUDO) vem DESMARCADA, com as linhas anotadas — a revisão avisa (risco_lei) e
   * só sai se a pessoa marcar. */
  mudancas.forEach((m) => {
    if (m.grupo !== "cabecalho" && m.grupo !== "pagina" && m.grupo !== "sumario") return;
    /* (19.236.0) no sumário, o TÍTULO DE DIVISÃO (LIVRO, TÍTULO, CAPÍTULO, SEÇÃO, ANEXO…) não é texto de lei, mesmo com
     * "%" no nome: na Resolução CGIBS 6, "CAPÍTULO II - DA REDUÇÃO EM TRINTA POR CENTO…" e "ANEXO V - … 100% DE
     * CRÉDITO…" seguravam as 563 linhas do sumário inteiro. Só o título: uma linha pontilhada qualquer com percentual
     * ("Alíquota de 17% nas operações internas ….. 14") pode ser tabela da lei e continua segurando. */
    const entrada = (s) => m.grupo === "sumario" && LEI_RE_INDICE_DIVISAO.test(s);
    const risco = (m.linhas || []).filter((ln) => { const s = String(sem[ln - 1] == null ? "" : sem[ln - 1]); return LEI_RE_SINAL_CONTEUDO.test(s) && !entrada(s); });
    if (risco.length) { m.riscoLei = risco; m.mantido = true; }
  });
  const ordem = { tachado: -1, invisiveis: 0, sumario: 0.5, cabecalho: 1, pagina: 2, grafia: 3, letras: 3.5, remissao: 4, quebra: 4.5, anexo: 5 };
  mudancas.sort((x, y) => (ordem[x.grupo] - ordem[y.grupo]) || (x.linhas[0] - y.linhas[0]));
  return { mudancas, linhas: linhas.length, blocos: cit.blocos, protegidas: protegidas.size, identificadores };
}

/* Aplica as ESCOLHAS de quem colou. decisoes = { [id]: true|false } — e, nos
 * anexos, "separar" | "manter" | "descartar". O que não foi decidido vale a
 * sugestão (true / "separar"). Com TODAS as mudanças recusadas, devolve o
 * texto exatamente como veio. NÃO grava nada.
 * Devolve { texto, anexos:[{titulo,texto}], resumo }. */
function leiAplicarPreprocesso(texto, mudancas, decisoes) {
  const bruto = String(texto == null ? "" : texto).replace(/\r\n?/g, "\n");
  const dec = decisoes || {};
  const cur = bruto.split("\n").map((t) => ({ t, x: false }));
  const anexos = [];
  const resumo = { invisiveis: 0, cabecalho: 0, pagina: 0, grafia: 0, letras: 0, remissao: 0,
    anexosSeparados: 0, anexosDescartados: 0 };
  let anexosRevogados = 0;
  const vale = (c) => (c.grupo === "anexo"
    ? (dec[c.id] === undefined ? "separar" : dec[c.id])
    : (dec[c.id] === undefined ? !c.mantido : !!dec[c.id]));
  let mexeu = false;
  let tachadoRemovido = 0;
  const realocar = [];

  /* os trechos riscados: aceitar = o trecho sai (a linha some se era só ele); recusar = fica como texto comum,
   * sem as marcas. Nenhuma marca ~~ sai daqui. */
  (mudancas || []).forEach((c) => {
    if (c.grupo !== "tachado") return;
    const tirar = vale(c);
    c.linhas.forEach((ln) => {
      const o = cur[ln - 1];
      if (!o) return;
      const cab = tirar && c.cabecalhos && c.cabecalhos[ln];
      let novo = cab ? leiTirarTachadoComCabecalho(o.t, cab) : leiTirarTachado(o.t, tirar);
      if (cab && /\(Revogado\)$/.test(novo)) {
        /* a nota de revogação na linha de baixo, sem risco ("Revogado pela lei complementar nº 018 de 2009)"):
         * entra no cabeçalho, com o parêntese que o risco engoliu */
        /* pula o resto do artigo riscado (as linhas seguintes desta mesma corrida, todas riscadas) */
        let k = ln;
        while (k < cur.length && (cur[k].x || !cur[k].t.trim()
          || (c.linhas.indexOf(k + 1) >= 0 && !leiTirarTachado(cur[k].t, true).trim()))) k++;
        /* a nota pode vir com o "(" riscado ("~~(~~Revogado pela …)"): olha o que sobra sem o risco */
        const nota = k < cur.length ? leiTirarTachado(cur[k].t, c.linhas.indexOf(k + 1) >= 0).trim() : "";
        if (nota.length <= 160 && /^\(?\s*revogad[^~]*\)\s*\.?$/i.test(nota)) {
          novo = novo.replace(/\(Revogado\)$/, "(" + nota.replace(/^\(\s*/, "").replace(/\s*\.$/, ""));
          cur[k].x = true;
        }
      }
      if (cab && c.mover && c.mover[ln]) {
        realocar.push({ antes: c.mover[ln], t: novo });
        o.x = true;
        mexeu = true;
        return;
      }
      if (novo === o.t) return;
      if (tirar && o.t.trim() && !novo.trim()) o.x = true;
      o.t = novo;
      mexeu = true;
    });
    if (tirar) tachadoRemovido += c.ocorrencias;
  });

  (mudancas || []).forEach((c) => {
    if (c.grupo === "invisiveis" && vale(c)) {
      cur.forEach((o) => { o.t = o.t.replace(LEI_RE_INVISIVEIS, ""); });
      resumo.invisiveis = c.ocorrencias; mexeu = true;
    }
  });
  (mudancas || []).forEach((c) => {
    if ((c.grupo === "cabecalho" || c.grupo === "pagina" || c.grupo === "sumario") && vale(c)) {
      c.linhas.forEach((ln) => { if (cur[ln - 1]) cur[ln - 1].x = true; });
      resumo[c.grupo] = (resumo[c.grupo] || 0) + c.linhas.length; mexeu = true;
    }
  });
  (mudancas || []).forEach((c) => {
    if (c.grupo === "grafia" && vale(c) && cur[c.linhas[0] - 1] && !cur[c.linhas[0] - 1].x) {
      /* o título de anexo riscado que é só identificador ("~~A N E X O V~~") fica sem as marcas no fim: corrige já sem elas */
      const g = c.novo != null ? c.novo : leiGrafiaDaLinha(leiTirarMarcasTachado(cur[c.linhas[0] - 1].t), { manterAspas: c.manterAspas });
      if (g !== null) { cur[c.linhas[0] - 1].t = g; resumo.grafia++; mexeu = true; }
    }
    if (c.grupo === "letras" && vale(c) && cur[c.linhas[0] - 1] && !cur[c.linhas[0] - 1].x) {
      const o = cur[c.linhas[0] - 1];
      const g = leiDesdobrarLetras(leiTirarMarcasTachado(o.t)) || leiDesespacarNota(leiTirarMarcasTachado(o.t));
      if (g !== null) { o.t = g; resumo.letras++; mexeu = true; }
    }
  });
  (mudancas || []).forEach((c) => {
    if (c.grupo !== "remissao" || !vale(c)) return;
    const i = c.linhas[0] - 1;
    if (!cur[i] || cur[i].x) return;
    let j = i - 1;
    while (j >= 0 && (cur[j].x || !cur[j].t.trim())) j--;
    if (j < 0) return;
    cur[j].t = cur[j].t.replace(/\s+$/, "") + " " + cur[i].t.trim();
    cur[i].x = true;
    resumo.remissao++; mexeu = true;
  });
  /* (19.228.0) as linhas partidas pelo PDF: cada uma vai para o fim da linha viva de cima */
  (mudancas || []).forEach((c) => {
    if (c.grupo !== "quebra" || !vale(c)) return;
    c.linhas.forEach((ln) => {
      const i = ln - 1;
      if (!cur[i] || cur[i].x || !cur[i].t.trim()) return;
      let j = i - 1;
      while (j >= 0 && (cur[j].x || !cur[j].t.trim())) j--;
      if (j < 0) return;
      const cima = cur[j].t.replace(/\s+$/, "");
      /* a palavra partida com hífen junta sem espaço ("NFS-" + "e" = "NFS-e") */
      cur[j].t = cima + (/[A-Za-zÀ-ú]-$/.test(cima) && /^[A-Za-zÀ-ú]/.test(cur[i].t.trim()) ? "" : " ") + cur[i].t.trim();
      cur[i].x = true;
      resumo.quebra = (resumo.quebra || 0) + 1; mexeu = true;
    });
  });
  (mudancas || []).forEach((c) => {
    if (c.grupo !== "anexo") return;
    const v = vale(c);
    if (v !== "separar" && v !== "descartar") return;
    const partes = [];
    for (let ln = c.linhas[0]; ln <= c.linhas[1]; ln++) {
      const o = cur[ln - 1];
      if (o && !o.x) { partes.push(leiTirarMarcasTachado(o.t)); o.x = true; }
    }
    if (v === "separar") {
      const novo = { titulo: c.titulo, texto: partes.join("\n").replace(/^\s+|\s+$/g, "") };
      if (c.revogado) {
        /* o mesmo formato que uma lei alteradora deixa ao revogar um anexo (leiAplicarAnexo) */
        novo.revogado = true;
        novo.fonteAlteracao = c.revogado.fonte || "";
        novo.historico = [{ fonte: c.revogado.fonte || "", data: "", dataLei: "", tipo: "anexo_rev" }];
        anexosRevogados++;
      }
      anexos.push(novo);
      resumo.anexosSeparados++;
    } else resumo.anexosDescartados++;
    mexeu = true;
  });

  cur.forEach((o) => { if (o.t.indexOf("~~") >= 0) { const s = leiTirarMarcasTachado(o.t); if (s !== o.t) { o.t = s; mexeu = true; } } });
  /* os cabeçalhos revogados fora de ordem entram antes do artigo vivo de número maior (no fim, para nenhuma outra
   * limpeza — grafia, remissão — tropeçar no que foi acrescentado à linha) */
  const porDestino = new Map();
  realocar.forEach((r) => {
    let k = r.antes - 1;
    while (k < cur.length && cur[k].x) k++;
    if (!porDestino.has(k)) porDestino.set(k, []);
    porDestino.get(k).push(r.t);
  });
  porDestino.forEach((ts, k) => {
    if (k < cur.length) cur[k].t = ts.join("\n\n") + "\n\n" + cur[k].t; else cur.push({ t: ts.join("\n\n"), x: false });
  });
  let saida = cur.filter((o) => !o.x).map((o) => o.t).join("\n");
  if (mexeu) saida = saida.replace(/\n{3,}/g, "\n\n").replace(/\s+$/, "");
  if (anexosRevogados) resumo.anexosRevogados = anexosRevogados;
  if (tachadoRemovido) resumo.tachado = tachadoRemovido;
  return { texto: mexeu ? saida : bruto, anexos, resumo };
}

/* =====================================================================
 * A ESTRUTURA DE UM ARTIGO — parágrafo, inciso, alínea e item, EM ORDEM
 *
 * A LC 95/1998 fixa a hierarquia: o ARTIGO se desdobra em PARÁGRAFOS (§ 1º,
 * § 10, Parágrafo único); o artigo ou o parágrafo enumera INCISOS (I, II…);
 * o inciso se desdobra em ALÍNEAS (a), b)…); a alínea, em ITENS (1., 2.…).
 * Uma alteração legal muitas vezes mexe só num inciso ou numa alínea e não
 * toca o caput — então o leitor precisa saber a QUAL parágrafo e a QUAL
 * inciso cada pedaço pertence.
 *
 * O ERRO QUE MOTIVOU ISTO. A primeira versão da conferência de repetidos
 * lia o rótulo do parágrafo só pelo número e ignorava o sufixo: "§ 4º",
 * "§ 4º-A", "§ 4º-B" e "§ 4º-C" da Constituição viravam "o §4º aparece 4
 * vezes", e a tela sugeria apagar três parágrafos legítimos. "§ 19" e
 * "§ 19-A" também. O sufixo é parte do endereço: § 4º-A é OUTRO parágrafo.
 *
 * COMO SE LÊ, E POR QUÊ EM ORDEM. Um rótulo só vale se for o PRÓXIMO da
 * sequência daquele nível: depois do inciso II espera-se o III (ou a alínea
 * a); depois da alínea b, a c. Isso é o que separa "II" de inciso de um
 * "II" de remissão ("os incisos II, III do caput") e é o que permite abrir
 * um trecho corrido ("I - …; II - …; III - …") sem cortar frase. Rótulo fora
 * de ordem no começo da linha vira unidade com `quebra:true` (sequência
 * recomeçada — o sinal de redação velha ao lado da nova).
 *
 * Devolve { caput, unidades[] }. Cada unidade: tipo, rotulo (como escrito),
 * chave (o endereço: "P4A", "P5>II", "P5>II>c"), texto próprio, linha (0 =
 * primeira do artigo), inicioDeLinha, quebra, nivel, pai, e depois de lido,
 * linhaFim/soLinhas (a extensão em linhas, com filhos).
 * ===================================================================== */
const LEI_RE_ROMANO = /^(?:M{0,3})(?:CM|CD|D?C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})$/;

function leiRomanoValor(s) {
  const t = String(s || "");
  if (!t || !LEI_RE_ROMANO.test(t)) return 0;
  const v = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  let total = 0;
  for (let i = 0; i < t.length; i++) {
    const a = v[t[i]], b = v[t[i + 1]] || 0;
    total += a < b ? -a : a;
  }
  return total;
}

function leiValorRomano(n) {
  const tab = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"],
    [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let r = "", x = n;
  tab.forEach(([v, s]) => { while (x >= v) { r += s; x -= v; } });
  return r;
}

/* Lê UM rótulo no começo de `s`. Não julga se está na ordem: só diz o que é. */
function leiLerRotulo(s) {
  let m = String(s).match(/^Par[áa]grafo\s+[úu]nico(?![A-Za-zÀ-ú])\.?/i);
  if (m) return { tipo: "paragrafo", unico: true, valor: 0, sufixo: "", rotulo: m[0], len: m[0].length };
  /* § 4º · § 4º-A · § 10 · §4º.  (o sufixo é COLADO ao número: "§ 4º - A lei…" não é 4º-A) */
  /* §§ 2º a 4º (Revogados): um só item que cobre a faixa */
  m = String(s).match(/^§§\s*(\d{1,3})\s*[ºo°ª]?\s*(?:a|ao|e|,)\s*(\d{1,3})\s*[ºo°ª]?/);
  if (m && /revogad|vetad/i.test(String(s).slice(0, 80))) {
    return { tipo: "paragrafo", unico: false, valor: Number(m[1]), valorFim: Number(m[2]), sufixo: "", rotulo: m[0].trim(), len: m[0].length };
  }
  m = String(s).match(/^§\s*(\d{1,3})\s*[ºo°ª]?(?:-([A-Z])(?![A-Za-zÀ-ú]))?\s*\.?(?=\s|[-–—:]|$|[A-ZÀ-Ú])/);
  if (m) return { tipo: "paragrafo", unico: false, valor: Number(m[1]), sufixo: m[2] || "", rotulo: m[0].trim(), len: m[0].length };
  /* inciso: romano maiúsculo, com sufixo colado (XIV-A), seguido de - . ) : ou espaço */
  /* II a IV (Revogados) */
  m = String(s).match(/^([IVXLCDM]{1,8})\s+(?:a|ao)\s+([IVXLCDM]{1,8})(?=[\s.:-]*\(?\s*revogad)/i);
  if (m && leiRomanoValor(m[1]) && leiRomanoValor(m[2])) {
    return { tipo: "inciso", valor: leiRomanoValor(m[1]), valorFim: leiRomanoValor(m[2]), sufixo: "", rotulo: m[0].trim(), len: m[0].length };
  }
  m = String(s).match(/^([IVXLCDM]{1,8})(?:-([A-Z])(?![A-Za-zÀ-ú]))?(?:\s*[-–—.):]\s*|\s+)(?=\S)/);
  if (m && leiRomanoValor(m[1])) {
    return { tipo: "inciso", valor: leiRomanoValor(m[1]), sufixo: m[2] || "", rotulo: m[0].trim(), len: m[0].length };
  }
  /* alínea: a) b) … */
  m = String(s).match(/^([a-z])\)\s*(?=\S)/);
  if (m) return { tipo: "alinea", valor: m[1].charCodeAt(0) - 96, sufixo: "", rotulo: m[0].trim(), len: m[0].length };
  /* item: 1. 2. … (só até 2 dígitos, com ponto ou parêntese e espaço depois) */
  m = String(s).match(/^(\d{1,2})\s*[.)]\s+(?=\S)/);
  if (m) return { tipo: "item", valor: Number(m[1]), sufixo: "", rotulo: m[0].trim(), len: m[0].length };
  return null;
}

function leiEstruturaArtigo(texto, opc) {
  const frag = !!(opc && opc.fragmento);
  const linhas = String(texto == null ? "" : texto).split("\n");
  const caput = { tipo: "caput", chave: "caput", rotulo: "", texto: "", linha: 0, inicioDeLinha: true,
    nivel: 0, quebra: false, pai: null, ultInc: null, ultAli: null, ultIte: null };
  const unidades = [];
  let par = caput, inc = null, ali = null, cur = caput;

  /* o que se ESPERA a seguir, em cada nível, dado onde a leitura está */
  const proximo = (u) => u && { valor: (u.valorFim || u.valor) + 1, mesmoValor: (u.valorFim || u.valor), sufixo: u.sufixo };
  const esperados = () => {
    const paiAli = inc || par, paiIte = ali || inc || par;
    return {
      inciso: par.ultInc ? proximo(par.ultInc) : { valor: 1, mesmoValor: 0, sufixo: "" },
      alinea: paiAli.ultAli ? proximo(paiAli.ultAli) : { valor: 1, mesmoValor: 0, sufixo: "" },
      item: paiIte.ultIte ? proximo(paiIte.ultIte) : { valor: 1, mesmoValor: 0, sufixo: "" },
    };
  };
  const naOrdem = (rot, esp) => {
    if (!esp) return false;
    if (rot.valor === esp.valor && !rot.sufixo) return true;
    /* II-A depois de II */
    if (rot.valor === esp.mesmoValor && rot.sufixo && esp.mesmoValor > 0) return true;
    return false;
  };
  /* aceito EM ORDEM (vale em qualquer posição) */
  const aceitaOrdem = (rot) => {
    if (rot.tipo === "paragrafo") return true;
    const e = esperados();
    if (rot.tipo === "inciso") return naOrdem(rot, e.inciso);
    if (rot.tipo === "alinea") return naOrdem(rot, e.alinea);
    return naOrdem(rot, e.item);
  };
  /* fora de ordem no COMEÇO da linha: sequência recomeçada, ou o 1º pedaço de um fragmento */
  const aceitaQuebra = (rot) => {
    if (rot.tipo === "paragrafo") return true;
    const e = esperados();
    const paiAli = inc || par, paiIte = ali || inc || par;
    const tem = rot.tipo === "inciso" ? par.ultInc : rot.tipo === "alinea" ? paiAli.ultAli : paiIte.ultIte;
    const ex = rot.tipo === "inciso" ? e.inciso : rot.tipo === "alinea" ? e.alinea : e.item;
    if (!tem) return frag;                       /* sem irmão anterior: só em fragmento */
    if (frag) return true;                       /* fragmento tem lacunas: II, V (III e IV não mudaram) */
    return rot.valor < ex.valor;                 /* recomeça (I depois de VII, a) depois de c)) */
  };

  /* em FRAGMENTO (lei que altera): o primeiro pedaço de um tipo pode começar em qualquer
   * letra/número ("f) companhias aéreas") — o resto do artigo não está no texto */
  const primeiroDoTipo = (rot) => {
    if (rot.tipo === "paragrafo") return true;
    const paiAli = inc || par, paiIte = ali || inc || par;
    const tem = rot.tipo === "inciso" ? par.ultInc : rot.tipo === "alinea" ? paiAli.ultAli : paiIte.ultIte;
    return !tem || rot.valor > (tem.valorFim || tem.valor);       /* ou um salto para a frente */
  };

  const criar = (rot, li, inicioDeLinha, quebra) => {
    const u = { tipo: rot.tipo, valor: rot.valor, valorFim: rot.valorFim || 0, sufixo: rot.sufixo, unico: !!rot.unico, rotulo: rot.rotulo,
      chave: "", texto: "", linha: li, inicioDeLinha, quebra, nivel: 0, pai: null,
      ultInc: null, ultAli: null, ultIte: null };
    if (rot.tipo === "paragrafo") {
      u.chave = rot.unico ? "PU" : "P" + rot.valor + rot.sufixo;
      u.nivel = 1; u.pai = caput; par = u; inc = null; ali = null;
    } else if (rot.tipo === "inciso") {
      const nome = leiValorRomano(rot.valor) + rot.sufixo;
      u.chave = (par === caput ? "" : par.chave + ">") + nome;
      u.nivel = 2; u.pai = par; par.ultInc = u; inc = u; ali = null;
    } else if (rot.tipo === "alinea") {
      const pai = inc || par;
      u.chave = (pai === caput ? "" : pai.chave + ">") + String.fromCharCode(96 + rot.valor);
      u.nivel = 3; u.pai = pai; pai.ultAli = u; ali = u;
    } else {
      const pai = ali || inc || par;
      u.chave = (pai === caput ? "" : pai.chave + ">") + rot.valor;
      u.nivel = 4; u.pai = pai; pai.ultIte = u;
    }
    unidades.push(u);
    cur = u;
    return u;
  };

  const juntar = (u, txt) => {
    const t = String(txt || "").trim();
    if (t) u.texto += (u.texto ? " " : "") + t;
  };

  /* o próximo rótulo DENTRO da linha (trecho corrido): só o que está em ordem,
   * depois de fim de frase, e — para parágrafo — com pontuação ou maiúscula */
  const proximoInline = (s) => {
    const re = /[.;:)\]”"⟧]\s+(?=\S)/g;
    let m;
    while ((m = re.exec(s)) !== null) {
      const p = m.index + m[0].length;
      const rot = leiLerRotulo(s.slice(p));
      if (rot && (aceitaOrdem(rot) || (frag && primeiroDoTipo(rot)))) return p;
    }
    return -1;
  };

  linhas.forEach((linha, li) => {
    let s = String(linha);
    if (li === 0) {
      const a = leiCasarArtigo(s);
      if (a) s = s.slice(a[0].length);
    }
    let inicio = true;
    while (s.trim()) {
      s = s.replace(/^\s+/, "");
      let rot = leiLerRotulo(s);
      let quebra = false;
      if (rot) {
        if (aceitaOrdem(rot)) quebra = false;
        else if (inicio && aceitaQuebra(rot)) quebra = true;
        else if (!inicio && frag && primeiroDoTipo(rot)) quebra = true;    /* 1º pedaço de um fragmento, no meio do trecho */
        else rot = null;
      }
      if (rot) { criar(rot, li, inicio, quebra); s = s.slice(rot.len); }
      const p = proximoInline(s);
      juntar(cur, p < 0 ? s : s.slice(0, p));
      if (p < 0) break;
      s = s.slice(p);
      inicio = false;
    }
  });

  /* a extensão de cada unidade em LINHAS, filhos incluídos: vai até a linha
   * antes da próxima unidade de nível igual ou menor */
  unidades.forEach((u, i) => {
    let k = i + 1;
    while (k < unidades.length && unidades[k].nivel > u.nivel) k++;
    const prox = unidades[k];
    let fim = prox ? prox.linha - 1 : linhas.length - 1;
    let soLinhas = u.inicioDeLinha && (!prox || prox.inicioDeLinha);
    if (prox && prox.linha === u.linha) { fim = u.linha; soLinhas = false; }
    while (fim > u.linha && !String(linhas[fim] || "").trim()) fim--;
    u.linhaFim = Math.max(u.linha, fim);
    u.soLinhas = soLinhas;
    /* a unidade inteira consta como revogada/vetada no texto ({tipo, fonte}) */
    u.revogacao = u.inicioDeLinha ? leiRevogacaoDoArtigo(linhas.slice(u.linha, u.linhaFim + 1)) : null;
  });
  return { caput, unidades, linhas: linhas.length };
}

/* =====================================================================
 * (19.43.0) AS REFERÊNCIAS AO PRÓPRIO ARTIGO: "ressalvado o disposto no inciso V", "o § 2º", "a alínea b"
 *
 * A lei cita as partes do MESMO artigo sem repetir o número dele, e o leitor de citações só via "art. N". Aqui saem as
 * referências soltas: inciso(s), §(§)/parágrafo único e alínea, com "do § 1º" / "do caput" / "do inciso II" quando a
 * frase diz de qual parte. Fica de fora o que aponta para OUTRO artigo ou lei ("inciso V do art. 155", "§ 2º da Lei…",
 * "art. 155, § 2º") e o rótulo com que a própria linha começa ("§ 1º O imposto…", "Parágrafo único."). Quem desenha
 * decide o resto pelo lugar: "no inciso V" escrito dentro do § 1º é o inciso V do § 1º (leiRelativasResolver).
 * ===================================================================== */
function leiRefsRelativas(txt) {
  const s = String(txt || "");
  const out = [];
  const ROM = "[IVXLC]{1,7}(?:-[A-Z])?";
  const NPAR = "\\d{1,3}\\s*[ºo°]?(?:-[A-Z])?";
  const PAR = "§\\s*" + NPAR + "|par[áa]grafo\\s+[úu]nico";
  const fimPal = "(?![A-Za-zÀ-ú0-9])";
  const lista = (n) => "(" + n + "(?:\\s*(?:,|e|ou|a)\\s+" + n + ")*)";
  /* a alínea primeiro: "alínea b do inciso II" é uma referência só, e não "inciso II" sozinho */
  const moldes = [
    { tipo: "alinea", re: new RegExp("\\b[Aa]l[íi]nea\\s+[\"“']?([a-z])[\"”']?" + fimPal + "(?:\\s+do\\s+inciso\\s+(" + ROM + ")" + fimPal + ")?", "g") },
    { tipo: "inciso", re: new RegExp("\\b[Ii]ncisos?\\s+" + lista(ROM) + fimPal + "(?:\\s+d[oa]\\s+(caput|" + PAR + ")" + fimPal + ")?", "g") },
    /* "§ 5º, III": o inciso do parágrafo, numa referência só */
    { tipo: "paragrafo", re: new RegExp("(?:§§?\\s*" + lista(NPAR) + "|([Pp]ar[áa]grafo\\s+[úu]nico))" + fimPal + "(?:\\s*,\\s*(" + ROM + ")(?=\\s*[;,.)]|\\s*$))?", "g") },
  ];
  /* depois da referência: "do art. 155", "da Lei…", "desta Constituição" — é de outro lugar */
  const fora = /^\s*,?\s*(?:d[oa]s?|n[oa]s?|pel[oa]s?)\s+(?:mesm[oa]\s+)?(?:art(?:igo)?s?\b|arts?\.|lei\b|leis\b|constitui|c[óo]digo|decreto|adct|ato\s+das|emenda|resolu|regimento|medida|estatuto|consolida)/i;
  const foraDesta = /^\s*,?\s*dest[ae]\s+(?:lei|constitui|c[óo]digo|decreto|emenda)/i;
  /* antes: "art. 155, § 2º, X" — a parte de uma citação de artigo */
  const antesArt = /\bart(?:igo)?s?\.?\s*\d{1,4}\s*[ºo°]?(?:-[A-Z])?\s*,?\s*(?:(?:§\s*\d{1,3}\s*[ºo°]?(?:-[A-Z])?|par[áa]grafo\s+[úu]nico|inciso\s+[IVXLC]+|[IVXLC]{1,7})\s*,?\s*)*$/i;
  const romanos = (t) => {
    const ns = String(t).split(/\s*(?:,|\be\b|\bou\b)\s*/).filter(Boolean);
    const r = [];
    ns.forEach((x) => {
      const m = x.match(/^([IVXLC]+(?:-[A-Z])?)\s+a\s+([IVXLC]+)$/);
      if (m && leiRomanoValor(m[1]) && leiRomanoValor(m[2]) && leiRomanoValor(m[2]) - leiRomanoValor(m[1]) < 30) {
        for (let v = leiRomanoValor(m[1]); v <= leiRomanoValor(m[2]); v++) r.push(leiValorRomano(v));
      } else x.split(/\s+a\s+/).forEach((y) => { if (/^[IVXLC]+(?:-[A-Z])?$/.test(y)) r.push(y); });
    });
    return r;
  };
  const pars = (t) => (String(t).match(/\d{1,3}\s*[ºo°]?(?:-[A-Z])?/g) || []).map((x) => x.replace(/\s+/g, ""));
  const doPar = (x) => (!x ? null : /caput/i.test(x) ? "caput" : /[úu]nico/i.test(x) ? "único" : pars(x)[0] || null);
  moldes.forEach(({ tipo, re }) => {
    let m;
    while ((m = re.exec(s)) !== null) {
      const ini = m.index, fim = ini + m[0].length;
      if (fora.test(s.slice(fim, fim + 70)) || foraDesta.test(s.slice(fim, fim + 40))) continue;
      if (antesArt.test(s.slice(Math.max(0, ini - 60), ini))) continue;
      if (out.some((o) => o.ini < fim && ini < o.fim)) continue;
      const r = { ini, fim, texto: m[0], tipo, incisos: [], paragrafos: [], alineas: [], base: null };
      if (tipo === "inciso") {
        r.incisos = romanos(m[1]);
        r.base = doPar(m[2]);
        if (r.base && r.base !== "caput") r.paragrafos = [r.base];
      } else if (tipo === "alinea") {
        r.alineas = [m[1]];
        if (m[2]) { r.incisos = [m[2]]; r.base = "inciso"; }
      } else {
        /* o rótulo da própria linha ("§ 1º O imposto…", "Parágrafo único.") não é referência */
        if (!s.slice(0, ini).trim()) continue;
        r.paragrafos = m[2] ? ["único"] : pars(m[1]);
        if (m[3] && r.paragrafos.length === 1) { r.incisos = [m[3]]; r.base = r.paragrafos[0]; }
      }
      if (!r.incisos.length && !r.paragrafos.length && !r.alineas.length) continue;
      out.push(r);
    }
  });
  return out.sort((a, b) => a.ini - b.ini);
}

/* "§ 4º-A" · "inciso II do § 5º" · "alínea c do inciso II" — para a tela dizer
 * de qual pedaço se fala */
function leiRotuloDaUnidade(u) {
  if (!u) return "";
  if (u.tipo === "paragrafo") return u.unico ? "parágrafo único" : "§" + u.valor + "º" + (u.sufixo ? "-" + u.sufixo : "");
  const meu = u.tipo === "inciso" ? "inciso " + leiValorRomano(u.valor) + u.sufixo
    : u.tipo === "alinea" ? "alínea " + String.fromCharCode(96 + u.valor) : "item " + u.valor;
  const pai = u.pai && u.pai.tipo !== "caput" ? leiRotuloDaUnidade(u.pai) : "";
  return pai ? meu + " do " + pai : meu;
}

/* As linhas ao redor de um trecho (1 = primeira linha do texto), com as do
 * trecho marcadas — para a tela mostrar como o trecho está na lei. */
function leiContextoDeLinhas(texto, linhaIni, linhaFim, antes, depois) {
  const L = String(texto == null ? "" : texto).split("\n");
  const de = Math.max(1, linhaIni - (antes || 0));
  const ate = Math.min(L.length, linhaFim + (depois || 0));
  const out = [];
  for (let n = de; n <= ate; n++) out.push({ n, texto: L[n - 1], alvo: n >= linhaIni && n <= linhaFim });
  return out;
}

/* =====================================================================
 * REPETIÇÃO DENTRO DO MESMO ARTIGO
 *
 * O PDF do Código de Caruaru (texto consolidado com tachados) traz, dentro
 * do Art. 9º, o "§5º" antigo e o "§5º" novo ("Redação dada pela LC 018");
 * no Art. 10, o "Parágrafo Único" antigo e o "§1º" novo ("Renumerado do
 * parágrafo único"). Não são artigos repetidos — leiDuplicados não os via —,
 * e a lei guardava as duas redações juntas, sem aviso.
 *
 * Só se aponta o que é SUSPEITO: o MESMO endereço (parágrafo com o mesmo
 * número E sufixo; ou inciso/alínea repetidos LADO A LADO no mesmo pai) duas
 * vezes no mesmo artigo. § 4º e § 4º-A são endereços diferentes e NUNCA são
 * apontados. O grupo sai no formato de leiDuplicados (a mesma tela escolhe
 * qual fica), com `intra: true` — a redação substituída não pode virar
 * "alteração", que só existe por artigo inteiro. Só entra candidato que
 * começa no começo de uma linha: o que está no meio de um trecho corrido
 * não se corta por linha.
 * ===================================================================== */
function leiRepetidosNoArtigo(texto, ignorar, opc) {
  /* LEI QUE ALTERA OUTRA (emenda, lei complementar alteradora): o "Art. 1º" dela traz, entre aspas, a nova
   * redação de VÁRIOS artigos de outra lei, cada um com os seus §1º, §2º, §3º… Como os artigos citados não
   * são artigos desta lei, todos esses parágrafos caem no mesmo artigo e o mesmo endereço se repete de
   * verdade — em artigos diferentes da lei alterada. Não é repetição: a EC 132/2023 dava 22 grupos falsos. */
  if (leiEhAlteradora(texto)) return [];
  const conferidos = {};
  (ignorar || []).forEach((n) => { conferidos[leiNumNormal(n)] = true; });
  const grupos = [];
  /* AS LINHAS CITADAS NÃO SÃO DESTE ARTIGO. Numa lei que só ALTERA outras em alguns artigos (a LC 214: 8% do
   * texto), o "Art. 517" traz entre aspas os §§ 1º, 2º, 3º… do art. 13 da LC 123, e o mesmo endereço se repete
   * de mentira: eram 17 dos 20 grupos que a pessoa tinha de decidir. As linhas citadas ficam em branco só para
   * ler a estrutura (as posições das linhas não mudam); os blocos que a pessoa mandou tratar como texto comum
   * (opc.recusados) voltam a valer como texto do artigo. */
  const cit = leiLerCitacoes(String(texto == null ? "" : texto).split("\n"), (opc && opc.recusados) || {});
  leiArtigos(texto, opc).forEach((a) => {
    const proprio = cit.citadas.size
      ? a.texto.split("\n").map((ln, k) => (cit.citadas.has(a.linha + k) ? "" : ln)).join("\n") : a.texto;
    const est = leiEstruturaArtigo(proprio);
    const linhas = a.texto.split("\n");
    const porChave = {};
    est.unidades.forEach((u, i) => { (porChave[u.tipo + "|" + u.chave] = porChave[u.tipo + "|" + u.chave] || []).push({ u, i }); });
    /* "Renumerado do parágrafo único" diz a QUAL parágrafo antigo este substitui */
    est.unidades.forEach((u, i) => {
      if (u.tipo !== "paragrafo" || u.unico) return;
      if (/\(\s*renumerad[oa]\s+do\s+par[áa]grafo\s+[úu]nico/i.test(u.texto)) {
        (porChave["paragrafo|PU"] = porChave["paragrafo|PU"] || []).push({ u, i, renum: true });
      }
    });
    Object.keys(porChave).forEach((k) => {
      let L = porChave[k].slice().sort((x, y) => x.i - y.i);
      let numeracao = "";
      if (L.length < 2) return;
      const u0 = L[0].u;
      /* inciso, alínea e item: só repetidos LADO A LADO (o mesmo pai, sem irmão no meio) */
      if (u0.tipo !== "paragrafo") {
        const lado = [];
        L.forEach((x, j) => { if (j > 0 && x.u.pai === L[j - 1].u.pai && x.i > L[j - 1].i
          && !est.unidades.slice(L[j - 1].i + 1, x.i).some((y) => y.pai === x.u.pai && y.tipo === x.u.tipo)) {
          if (lado.indexOf(L[j - 1]) < 0) lado.push(L[j - 1]);
          lado.push(x);
        } });
        L = lado;
        if (L.length < 2) return;
        /* (19.224.0) NUMERAÇÃO REPETIDA NO PRÓPRIO TEXTO, NÃO REDAÇÃO REPETIDA. LC 214/2025, arts. 444 e 462, § 4º:
         * "I - a revenda…; II - não se comprove o ingresso…; e II - o bem seja revendido…" — e nenhum III. São três
         * dispositivos diferentes; o segundo "II" é o III com o número errado. Continua na conferência (é por ela que
         * a pessoa corrige o número no ✎ do artigo, e aí a citação ao "III" acha o inciso), mas DITO como é: motivo
         * "numeracao", com o número que falta. Vale quando: são dois, lado a lado, de texto diferente, nenhum com marca de
         * redação, revogação, veto ou inclusão, e o número seguinte NÃO existe (I, II, II sem III; I, I, III sem II). */
        if (L.length === 2 && !u0.sufixo) {
          const irmaos = est.unidades.filter((y) => y.pai === u0.pai && y.tipo === u0.tipo && !y.sufixo);
          const tem = (v) => irmaos.some((y) => y.valor === v);
          const corpoDe = (x) => linhas.slice(x.u.linha, x.u.linhaFim + 1).join("\n");
          const neutro = (x) => { const tp = leiSinaisDoArtigo({ corpo: corpoDe(x) }).tipo; return !tp || tp === "incompleto"; };
          const semRotulo = (x) => leiNormalizaTexto(corpoDe(x)).replace(/^\S+\s*[-–—.)]\s*/, "");
          if (semRotulo(L[0]) !== semRotulo(L[1]) && L.every(neutro) && !tem(u0.valor + 1)) {
            numeracao = u0.tipo === "inciso" ? leiValorRomano(u0.valor + 1) : u0.tipo === "alinea" ? String.fromCharCode(97 + u0.valor) + ")" : String(u0.valor + 1);
          }
        }
      }
      if (!L.every((x) => x.u.soLinhas)) return;
      const num = a.num + "#" + u0.chave;
      if (conferidos[leiNumNormal(num)]) return;
      const cands = L.map((x, pos) => {
        const ls = linhas.slice(x.u.linha, x.u.linhaFim + 1);
        const t = ls.join("\n");
        return { indice: 1000000 + (a.linha + x.u.linha) * 4 + pos, linha: a.linha + x.u.linha,
          linhaFim: a.linha + x.u.linhaFim, texto: t, corpo: t, pos, sinais: leiSinaisDoArtigo({ corpo: t }) };
      });
      const s = leiSugerirEntre(cands);
      const rot = leiRotuloDaUnidade(u0);
      grupos.push({
        num, numCru: a.numCru + " — " + rot, rotulo: a.rotulo + " — " + rot,
        candidatos: cands, sugerido: s.melhor.indice, confianca: s.confianca,
        motivo: numeracao ? "numeracao" : s.motivo, fonte: s.fonte, intra: true, esperado: numeracao || undefined,
        ordem: leiNumOrdem(a.num) * 100000 + 1 + Math.min(u0.linha, 900),
      });
    });
  });
  return grupos;
}

/* (19.37.0) O QUE A PESSOA JÁ CORRIGIU NÃO É MAIS REPETIDO. Os repetidos DENTRO de um artigo ("inciso I aparece 2
 * vezes") são lidos no texto GUARDADO; quem corrige em "editar" grava a redação nova como ALTERAÇÃO do artigo, por
 * cima — o texto guardado continua com os dois "I." e o aviso não sumia nunca (art. 433-S do CTM de Caruaru,
 * renumerado à mão para II). Com alteração no artigo, vale a redação dela: revogado ou sem a repetição, o grupo sai. */
function leiRepetidosVigentes(l, grupos) {
  const alt = (l && l.alteracoes) || {};
  return (grupos || []).filter((g) => {
    if (!g || !g.intra) return true;
    const n = String(g.num || "");
    const i = n.indexOf("#");
    if (i < 0) return true;
    const ov = alt[leiNumNormal(n.slice(0, i))];
    if (!ov) return true;
    if (ov.revogado) return false;
    return leiRepetidosNoArtigo(String(ov.texto || "")).some((x) => x.intra && String(x.num).slice(String(x.num).indexOf("#")) === n.slice(i));
  });
}

/* =====================================================================
 * A LEI QUE ALTERA OUTRA — ler as alterações e propor o texto novo
 *
 * O CASO REAL. A LC 95/2022, a 112/2023 e a 145/2024 alteram o Código
 * Tributário de Caruaru (LC 15/2009) SEM trazer a lei inteira: trazem só os
 * dispositivos alterados, entre aspas, com marcas — "(NR)" nova redação,
 * "(AC)" acréscimo, "REVOGADO", e "[...]" no lugar do que não mudou. O
 * "Art. 1º" delas é da PRÓPRIA lei alteradora, não do Código. Colar isso na
 * atualização "de lei inteira" produzia "Art. 1º mudou" e centenas de
 * "revogado" (ver leiPreprocessar/leiUpdGuardas).
 *
 * O QUE ISTO FAZ, e o que NÃO faz:
 *  1. Separa os artigos PRÓPRIOS da lei alteradora (a sequência 1º, 2º, 3º…)
 *     dos artigos-ALVO (os citados). Nunca decide sozinho o texto novo.
 *  2. De cada artigo-alvo lê os pedaços por endereço (parágrafo, inciso,
 *     alínea) e a marca de cada um: nova redação, acréscimo, revogado ou
 *     omitido "[...]". O artigo pode vir INTEIRO (sem "[...]") ou só em
 *     PARTES — e uma parte pode mexer num inciso sem tocar o caput.
 *  3. Monta o texto proposto MESCLANDO as partes no artigo vigente (leiMesclar
 *     Fragmento). Onde não acha o dispositivo, diz qual — e a pessoa edita.
 *  4. Lê as ordens de revogar ("Fica revogado o art. 5º", "Revoga-se o § 2º
 *     do art. 296") e AVISA dos Anexos ("Ficam substituídos os Anexos…"), que
 *     não são atualizados automaticamente.
 * ===================================================================== */
/* Emenda constitucional (e outras leis "de Diário Oficial") marca o omitido com uma FILEIRA NUA de pontos —
 * "Art. 43. ......................... § 4º Sempre que possível..." — sem colchete nem parêntese, diferente do
 * "[...]" que uma lei ordinária costuma trazer. Cinco ou mais pontos (o mesmo limiar de leiSemPontilhado, que já
 * lida com isso só na LEITURA): quatro ainda podem ser uma abreviação com ponto final grudado. Sem reconhecer essa
 * fileira aqui, a mescla da "lei que altera" (leiLerBlocoAlterado) achava "temOmissao: false" e tratava o artigo
 * como colado por INTEIRO — o caput virava a própria fileira de pontos, sem alerta nenhum (visto colando a EC
 * 132/2023 de verdade: o caput do art. 43 e de outros ficava ". ..................... (Redação dada por …)"). */
const LEI_RE_OMISSAO = /\[\s*(?:\.{3}|…)\s*\]|\(\s*(?:\.{3}|…)\s*\)|\.{5,}/g;
const LEI_OMITIDO = "⟦…⟧";
const LEI_MESES = { janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6,
  julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12 };

/* a data da lei, do título ("DE 23 DE DEZEMBRO DE 2024") → "2024-12-23" */
function leiDataDaLei(texto) {
  const cab = String(texto || "").slice(0, 3000);
  const m = cab.match(/\bDE\s+(\d{1,2})[ºo°]?\s+DE\s+([A-Za-zçÇãÃ]+)\s+DE\s+(\d{4})/i);
  if (!m) return "";
  const mes = LEI_MESES[leiTxtChave(m[2])];
  if (!mes) return "";
  return m[3] + "-" + String(mes).padStart(2, "0") + "-" + String(m[1]).padStart(2, "0");
}

/* Os cabeçalhos "Art. N" da lei alteradora, no meio de linha ou não, com a posição. */
function leiCabecalhosAlteradora(s) {
  /* Os sufixos aparecem de três jeitos: "Art. 273-A", "Art. 343A" e — nos PDFs consolidados —
   * "Art. 356. B São responsáveis…" (número, ponto, LETRA, texto). O terceiro é ambíguo com o
   * artigo definido ("Art. 10. O prazo…"): só vale sem ordinal, e as letras A, E e O só valem
   * se a vizinha (B; D ou F; N ou P) aparece no mesmo número.
   * (v18.65.0) Com os PDFs da LC 145/2024 de Caruaru: o sufixo também vem com HÍFEN depois da letra
   * ("Art. 356. A - São responsáveis…"), e o cabeçalho pode vir depois de uma palavra em MAIÚSCULAS sem
   * pontuação ("§ 2º REVOGADO Art. 4º A Lei Complementar…", na LC 95/2022).
   * (19.36.0) E com ESPAÇO depois do hífen: "Art. 343- A. As taxas…" (LC 145/2024). Lido como "Art. 343" de caput
   * "A. As taxas…", o texto do 343-A foi gravado POR CIMA do art. 343. O espaço só vale com o hífen colado no número
   * e a letra seguida de ponto — "Art. 5- A lei…" continua sendo o art. 5. */
  const re = /(^|\n|[.:;)\]”"]\s+|[A-ZÀ-Ú]{3,}\s+)(["“]?\s*)(Arts?\.?|Artigo)\s*(\d{1,4})(?:([A-Z])(?![A-Za-zÀ-ú])|\s*([ºo°ª]?)(?:[-–](?:[ \t]+(?=[A-Z]\.\s))?([A-Z])(?![A-Za-zÀ-ú]))?(\.\s+([A-Z])(?=\s+[A-ZÀ-Ú(\["“]|\s*[-–—]\s))?)(?!\d)/g;
  const hs = [];
  let m;
  while ((m = re.exec(s)) !== null) {
    const ini = m.index + m[1].length + m[2].length;
    const fimTotal = m.index + m[0].length;
    const letraPonto = m[9] || "";
    hs.push({ ini, fim: fimTotal, fimBase: fimTotal - (m[8] ? m[8].length : 0), inteiro: Number(m[4]),
      sufixo: m[5] || m[7] || "", letraPonto, ord: m[6] || "", cru: m[4], aspas: /["“]/.test(m[2] || "") });
  }
  const tem = (int, L) => hs.some((x) => x.inteiro === int && x.letraPonto === L);
  hs.forEach((h) => {
    if (h.letraPonto) {
      const L = h.letraPonto;
      const vizinha = tem(h.inteiro, String.fromCharCode(L.charCodeAt(0) - 1)) || tem(h.inteiro, String.fromCharCode(L.charCodeAt(0) + 1));
      const valida = h.ord === "" && (!/[AEO]/.test(L) || vizinha);
      if (valida) h.sufixo = L; else h.fim = h.fimBase;
    }
    h.numCru = h.cru + (h.sufixo ? "-" + h.sufixo : "");
    h.num = leiNumNormal(h.numCru);
  });
  return hs;
}

/* A marca de um pedaço, e o texto sem a marca */
function leiMarcaDoTrecho(txt) {
  const t = String(txt || "");
  const limpo = t.replace(/\(\s*(?:NR|AC)\s*\)/g, "").split(LEI_OMITIDO).join(" ").replace(/\s+/g, " ").trim();
  let acao = "sem";
  if (/\(\s*NR\s*\)/.test(t)) acao = "nr";
  else if (/\(\s*AC\s*\)/.test(t)) acao = "ac";
  else if (/^\(?\s*revogad[oa]s?\b/i.test(limpo) || /^\S{0,12}\s*\(?\s*revogad/i.test(limpo)) acao = "rev";
  else if (!limpo) acao = "omitido";
  return { acao, texto: limpo };
}

/* O corpo de UM artigo-alvo: caput + unidades com marca; inteiro ou parcial. */
function leiLerBlocoAlterado(corpo) {
  /* (v18.65.0) nos PDFs da LC 112/2023 a aspa que FECHA o texto citado vem como “ (a de abrir); e em "Art. 356. A -
   * São responsáveis" (LC 145/2024) sobra o hífen que separava a letra do texto */
  const s0 = String(corpo || "").replace(/[“”"]/g, " ").replace(/^\s*[-–—]\s+/, "");
  const temOmissao = new RegExp(LEI_RE_OMISSAO.source).test(s0);
  const s = s0.replace(new RegExp(LEI_RE_OMISSAO.source, "g"), " " + LEI_OMITIDO + " ");
  const est = leiEstruturaArtigo(s, { fragmento: true });
  const cap = leiMarcaDoTrecho(est.caput.texto);
  /* LC 145/2024, art. 248: depois do §6º vêm III–XX "(Revogado)" e, em
   * seguida, os parágrafos revogados. Esses incisos continuam a sequência do
   * CAPUT (I, II, III…), não são filhos do §6º. Exigir uma sequência de pelo
   * menos dois evita reenquadrar um inciso isolado realmente pertencente a um
   * parágrafo. */
  const noCaput = new Set();
  const ultimosCaput = est.unidades.filter((u) => u.tipo === "inciso" && u.pai === est.caput);
  let esperado = ultimosCaput.length ? (ultimosCaput[ultimosCaput.length - 1].valorFim || ultimosCaput[ultimosCaput.length - 1].valor) + 1 : 0;
  for (let i = 0; i < est.unidades.length && esperado; i++) {
    const u = est.unidades[i];
    if (u.tipo !== "inciso" || !u.pai || u.pai.tipo !== "paragrafo" || u.valor !== esperado
      || leiMarcaDoTrecho(u.texto).acao !== "rev") continue;
    let j = i, valor = esperado;
    while (j < est.unidades.length) {
      const v = est.unidades[j];
      if (v.tipo !== "inciso" || v.pai !== u.pai || v.valor !== valor || leiMarcaDoTrecho(v.texto).acao !== "rev") break;
      j++; valor++;
    }
    if (j - i >= 2) {
      for (let k = i; k < j; k++) noCaput.add(k);
      esperado = valor;
      i = j - 1;
    }
  }
  const unidades = est.unidades.map((u, idx) => {
    const mk = leiMarcaDoTrecho(u.texto);
    const caputRev = noCaput.has(idx);
    return { tipo: u.tipo, chave: caputRev ? leiValorRomano(u.valor) + u.sufixo : u.chave,
      rotulo: u.rotulo, texto: mk.texto, acao: mk.acao,
      nivel: caputRev ? 2 : u.nivel, valor: u.valor, sufixo: u.sufixo, unico: u.unico };
  });
  /* "Art. 274. A" + incisos: um caput que sobrou só com a letra inicial não é caput */
  const caputVazio = cap.acao === "omitido" || (cap.texto.length < 12 && cap.acao !== "rev");
  const parcial = temOmissao || (caputVazio && unidades.length > 0);
  return { caputTexto: caputVazio ? "" : cap.texto, caputAcao: caputVazio ? "omitido" : cap.acao,
    unidades, parcial, temOmissao, revogado: cap.acao === "rev" && !unidades.length && !temOmissao };
}

/* Onde entra um pedaço NOVO na lista plana do artigo: depois do irmão anterior
 * (com o que pende dele), ou antes do primeiro irmão, ou logo abaixo do pai. */
function leiPosicaoDeInsercao(L, u) {
  const paiChave = u.chave.indexOf(">") >= 0 ? u.chave.slice(0, u.chave.lastIndexOf(">")) : "";
  const irmaos = [];
  L.forEach((x, i) => {
    if (i === 0 || x.tipo !== u.tipo) return;
    const pc = x.chave.indexOf(">") >= 0 ? x.chave.slice(0, x.chave.lastIndexOf(">")) : "";
    if (pc === paiChave) irmaos.push(i);
  });
  const antes = (x) => (x.unico ? 0 : (x.valor || 0)) * 100 + (x.sufixo ? x.sufixo.charCodeAt(0) - 64 : 0);
  const meu = antes(u);
  const fimDoSubtree = (i) => { let k = i + 1; while (k < L.length && (L[k].nivel || 0) > (L[i].nivel || 0)) k++; return k; };
  let ant = -1;
  irmaos.forEach((i) => { if (antes(L[i]) <= meu) ant = i; });
  if (ant >= 0) return fimDoSubtree(ant);
  if (irmaos.length) return irmaos[0];
  if (u.tipo === "paragrafo") return L.length;
  if (!paiChave) return 1;                                     /* logo depois do caput */
  const pai = L.findIndex((x) => x.chave === paiChave);
  return pai >= 0 ? pai + 1 : L.length;
}

/* MESCLA as partes de um artigo-alvo no artigo vigente. Só atua pelo ENDEREÇO
 * (chave): "II" do caput, "P4A", "P2>II>b". Devolve o texto proposto e o que
 * não conseguiu localizar. `opc.fonte` acrescenta "(Redação dada por …)". */
function leiMesclarFragmento(baseTexto, bloco, opc) {
  const fonte = opc && opc.fonte;
  const est = leiEstruturaArtigo(baseTexto);
  const h = leiCasarArtigo(String(baseTexto).split("\n")[0]);
  const prefixo = h ? h[0].replace(/\s+$/, "") : ((opc && opc.prefixo) || "");
  const L = [{ tipo: "caput", chave: "caput", rotulo: "", texto: est.caput.texto, nivel: 0 }].concat(
    est.unidades.map((u) => ({ tipo: u.tipo, chave: u.chave, rotulo: u.rotulo, texto: u.texto,
      nivel: u.nivel, valor: u.valor, sufixo: u.sufixo, unico: u.unico })));
  const problemas = [];
  const nota = (acao) => (fonte ? (acao === "ac" ? " (Incluído por " : " (Redação dada por ") + fonte + ")" : "");
  /* (19.36.0) o trecho DA LEI ALTERADORA que deu origem a cada problema — o aviso mostra de onde veio */
  const trechoDe = (u) => (String(u.rotulo || "").trim() + " " + (u.acao === "rev" ? "(Revogado)" : String(u.texto || "").trim())).trim();
  let mudou = 0;
  if (bloco.caputTexto && bloco.caputAcao === "nr") { L[0].texto = bloco.caputTexto + nota("nr"); mudou++; }
  /* Num mesmo bloco podem vir "§1º Novo. (AC)" e "§1º (Revogado)":
   * a segunda marca atinge a REDAÇÃO ANTIGA. Revogar primeiro e acrescentar
   * depois evita apagar o texto novo (LC 145/2024, art. 248). */
  const repostos = {};
  bloco.unidades.forEach((u) => {
    if (u.acao !== "rev" && u.acao !== "omitido") repostos[u.tipo + "|" + u.chave] = true;
  });
  const ordem = bloco.unidades.map((u, idx) => ({ u, idx })).sort((a, b) => {
    const ra = a.u.acao === "rev" ? 0 : 1, rb = b.u.acao === "rev" ? 0 : 1;
    return ra - rb || a.idx - b.idx;
  });
  ordem.forEach(({ u }) => {
    if (u.acao === "omitido") return;
    const rot = leiRotuloDaUnidade({ tipo: u.tipo, unico: u.unico, valor: u.valor, sufixo: u.sufixo,
      pai: u.chave.indexOf(">") >= 0 ? paiDe(L, u) : null });
    const i = L.findIndex((x) => x.chave === u.chave && x.tipo === u.tipo);
    if (u.acao === "rev") {
      if (i >= 0) { L[i].texto = "(Revogado" + (fonte ? " por " + fonte : "") + ")"; mudou++; }
      else if (!repostos[u.tipo + "|" + u.chave]) problemas.push({ k: "nao_achou", unidade: rot, trecho: trechoDe(u) });
      return;
    }
    const acao = u.acao === "sem" ? (i >= 0 ? "nr" : "ac") : u.acao;
    if (i >= 0) {
      const estavaRevogado = /^\(Revogado\b/i.test(String(L[i].texto || "").trim());
      if (acao === "ac" && !estavaRevogado) problemas.push({ k: "ja_existia", unidade: rot, trecho: trechoDe(u), atual: String(L[i].texto || "") });
      L[i].texto = u.texto + nota(acao);
      mudou++;
      return;
    }
    if (acao === "nr") problemas.push({ k: "nao_existia", unidade: rot, trecho: trechoDe(u) });
    L.splice(leiPosicaoDeInsercao(L, u), 0, { tipo: u.tipo, chave: u.chave, rotulo: u.rotulo,
      texto: u.texto + nota("ac"), nivel: u.nivel, valor: u.valor, sufixo: u.sufixo, unico: u.unico });
    mudou++;
  });
  return { texto: leiMontarArtigo(prefixo, L), ok: problemas.length === 0, problemas, mudou };
}

function paiDe(L, u) {
  const pc = u.chave.slice(0, u.chave.lastIndexOf(">"));
  const x = L.filter((y) => y.chave === pc)[0];
  return x ? { tipo: x.tipo, unico: x.unico, valor: x.valor, sufixo: x.sufixo, pai: null } : null;
}

/* a lista plana de volta em linhas: "Art. N. caput" + uma linha por pedaço */
function leiMontarArtigo(prefixo, L) {
  const cab = (String(prefixo || "") + " " + (L[0] ? L[0].texto : "")).trim();
  const resto = L.slice(1).map((x) => (String(x.rotulo || "") + " " + String(x.texto || "")).trim());
  return [cab].concat(resto).join("\n");
}

/* Lê a lei alteradora inteira. Devolve:
 *   { ident, curto, dataLei, blocos:[{num,numCru,corpo,bloco}], revogacoes:[{num,unidade}],
 *     avisos:[{k:"anexo",texto}], proprios:n } */
/* =====================================================================
 * A FILA DAS LEIS QUE ALTERAM (v18.67.0)
 *
 * O CTM de Caruaru (LC 15/2009) e as leis que o alteram (LC 95/2022, LC
 * 112/2023, LC 145/2024) são PDFs separados. A pessoa junta todos no mesmo
 * fluxo — na criação da lei ou depois — e o app aplica um por um, na ORDEM
 * DE DATA (aplicar a de 2024 antes da de 2022 deixaria a redação velha por
 * cima da nova), cada um pela conferência artigo a artigo que já existe.
 * Um item: nome (do próprio texto: "LC 95/2022"), data da lei, o texto e de
 * onde veio. A mesma lei duas vezes fica uma só (a última).
 * ===================================================================== */
function leiFilaItem(texto, origem) {
  const tx = String(texto || "");
  let ident = leiIdentificar(tx);
  /* o PDF do Leis.org começa com "NORMA EM VIGOR LEI COMPLEMENTAR Nº 95…": procura o título nas primeiras linhas.
   * (19.293.0) Só em MAIÚSCULAS, como título: "Lei"/"Decreto" em caixa baixa no começo do texto é CITAÇÃO — a ementa do
   * Decreto 11.462/2023 ("Regulamenta os art. 82 a art. 86 da Lei nº 14.133…") batizava o decreto de "Lei 14.133/2021".
   * Sem título achado, o nome fica em branco para a pessoa digitar: nome nenhum é melhor que um nome errado. */
  if (!ident) {
    const i = tx.slice(0, 800).search(/\b(?:LEI|DECRETO|EMENDA|MEDIDA)\b/);
    if (i > 0) ident = leiIdentificar(tx.slice(i));
  }
  return { id: "fa" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    nome: (ident && ident.curto) || String(origem || "").replace(/\.(docx|html?)$/i, "") || "?",
    dataLei: leiDataDaLei(tx), texto: tx, origem: String(origem || ""), chars: tx.length,
    alteradora: leiPareceAlteradora(tx).sim };
}
/* por data da lei (sem data, no fim, na ordem em que entraram) */
function leiFilaOrdenar(lista) {
  return (lista || []).map((x, i) => [x, i]).sort((a, b) => {
    const da = a[0].dataLei || "9999", db = b[0].dataLei || "9999";
    return da < db ? -1 : da > db ? 1 : a[1] - b[1];
  }).map((p) => p[0]);
}
function leiFilaJuntar(lista, item) {
  const fora = (lista || []).filter((x) => leiTxtChave(x.nome) !== leiTxtChave(item.nome));
  return leiFilaOrdenar(fora.concat([item]));
}

/* o começo de um artigo da PRÓPRIA lei que altera: uma ordem sobre a outra lei ("O art. 279 … passa a vigorar",
 * "A Lei Complementar nº 15 … passa a vigorar acrescida", "Fica revogado…", "Esta Lei entra em vigor…") */
const LEI_RE_ORDEM_PROPRIA = /^\s*[ºo°.]?\s*(?:(?:O|Os|A|As)\s+(?:arts?\.|artigos?|caput|§|par[áa]grafo|incisos?|al[íi]neas?|Lei|Anexos?|Tabelas?)|Fica(?:m)?\s|Revoga(?:m)?-se|Esta\s+Lei|Este\s+(?:C[óo]digo|artigo))[\s\S]{0,350}?(?:passa(?:m|rá|rão)?\s+a\s+vigorar|revogad|entra(?:r[áa])?\s+em\s+vigor|acrescid|vig[êe]ncia|produz(?:ir[áa])?\s+efeitos)/i;

function leiLerAlteradora(texto, alvo) {
  const bruto = String(texto == null ? "" : texto).replace(/\r\n?/g, "\n");
  const ident = leiIdentificar(bruto);
  /* os ANEXOS (tabelas no fim da lei alteradora) saem antes de ler os artigos */
  const sep = leiAnexosDaAlteradora(bruto);
  const s = sep.texto;
  const hs = leiCabecalhosAlteradora(s);
  const par = { ident, curto: (ident && ident.curto) || "", dataLei: leiDataDaLei(bruto), blocos: [],
    revogacoes: [], avisos: [], proprios: 0, ordensAnexo: [], anexos: sep.anexos, textoSemAnexos: s };
  let proximo = 1;
  hs.forEach((h, i) => {
    const seg = s.slice(h.fim, i + 1 < hs.length ? hs[i + 1].ini : s.length);
    const omissaoLogo = /^\s*\.?\s*(?:\[\s*(?:\.{3}|…)\s*\]|\(\s*(?:\.{3}|…)\s*\))/.test(seg);
    /* (v18.65.0) um artigo PRÓPRIO perdido (o 4º da LC 95/2022) fazia os seguintes (5º a 28º, cada um uma ordem
     * "O art. 279 … passa a vigorar…") virarem alterações dos arts. 5 a 28 da lei alvo. Uma ORDEM no começo do
     * artigo — e o número logo adiante na sequência — também o faz próprio. */
    const ordem = h.inteiro > proximo && h.inteiro <= proximo + 3 && !h.sufixo && !omissaoLogo && LEI_RE_ORDEM_PROPRIA.test(seg.slice(0, 400));
    /* (v18.67.0) depois de ASPAS DE ABRIR é texto citado, nunca artigo da própria lei: "…alterações: “Art. 2º O imposto…”
     * Art. 2º Esta Lei entra em vigor" fazia o 2º CITADO passar por próprio (era o número seguinte) e o "Esta Lei entra em
     * vigor" virar a nova redação do art. 2 da lei alvo */
    h.proprio = !h.aspas && ((h.inteiro === proximo && !h.sufixo && !omissaoLogo) || ordem);
    if (h.proprio) proximo = h.inteiro + 1;
    h.seg = seg;
  });
  hs.forEach((h) => {
    if (h.proprio) {
      par.proprios++;
      leiDiretivasDoArtigoProprio(h.seg, alvo, par);
      return;
    }
    const bloco = leiLerBlocoAlterado(h.seg);
    /* (19.36.0) o ponto do cabeçalho ("Art. 343-A. As taxas…") ficava no caput: "Art. 343-A. . As taxas…". Só UM
     * ponto (ou traço) seguido de espaço e texto — "..." é marca de omissão e fica */
    if (bloco && typeof bloco.caputTexto === "string") bloco.caputTexto = bloco.caputTexto.replace(/^\s*[.\-–—](?!\.)\s+(?=[A-Za-zÀ-ú"“(])/, "");
    par.blocos.push({ num: h.num, numCru: h.numCru, corpo: h.seg, bloco });
  });
  return par;
}

/* As ordens do artigo PRÓPRIO que não trazem texto entre aspas:
 * "Fica revogado o art. 5º", "Revogam-se os arts. 12 a 15", "Revoga-se o § 2º do
 * art. 296", e as menções a Anexos (que só se avisam). */
function leiDiretivasDoArtigoProprio(seg, alvo, par) {
  /* "art. 5º" tem ponto: protege as abreviaturas antes de cortar as frases */
  const frases = String(seg).replace(/\b(arts?|inc|n)\./gi, "$1\u0001").split(/[.;:]\s+/);
  frases.forEach((fr) => {
    const f = fr.replace(/\u0001/g, ".").replace(/\s+/g, " ").trim();
    if (!f) return;
    if (/\banexos?\b/i.test(f) && /substitu|revog|alter|inclu|acrescent|nova reda|passa(?:m|rá|rão)?\s+a\s+vigorar/i.test(f)) {
      const oa = leiOrdemDeAnexo(f);
      if (oa) par.ordensAnexo.push(oa);
      else par.avisos.push({ k: "anexo", texto: f.slice(0, 160) });
      return;
    }
    if (!/^(?:fica(?:m)?\s+revogad|revog(?:a-se|am-se)|s[ãa]o\s+revogad)/i.test(f) || /passa(?:m|rá|rão)?\s+a\s+vigorar/i.test(f)) return;
    /* "§ 2º do art. 296", "parágrafo único do art. 5º", "inciso II do art. 10" e
     * "alínea 'i', do inciso I do art. 248". A frase pode misturar essas unidades
     * com artigos inteiros: uma não impede a leitura das outras (LC 95/2022, art. 27). */
    const re = /((?:al[íi]nea\s+["'“”]?[a-z]["'“”]?\s*,?\s+do\s+inciso\s+[IVXLC]{1,6})|(?:inciso\s+[IVXLC]{1,6})|(?:§\s*\d{1,3}[ºo°]?(?:-[A-Z])?)|(?:par[áa]grafo\s+[úu]nico))\s+do\s+art(?:igo)?\.?\s*(\d{1,4}(?:[ºo°])?(?:-[A-Z]){0,2})/gi;
    let m;
    const comSub = {};
    const vistos = {};
    const incluir = (num, unidade) => {
      const u = unidade || { incisos: [], paragrafos: [], alineas: [] };
      const chave = num + "|" + u.incisos.join(",") + "|" + u.paragrafos.join(",") + "|" + u.alineas.join(",");
      if (vistos[chave]) return;
      vistos[chave] = true;
      par.revogacoes.push({ num, unidade });
    };
    while ((m = re.exec(f)) !== null) {
      const num = leiNumNormal(m[2]);
      const sub = { incisos: [], paragrafos: [], alineas: [] };
      leiLerSubEndereco(m[1], sub);
      const ma = m[1].match(/al[íi]nea\s+["'“”]?([a-z])["'“”]?/i);
      if (ma && !sub.alineas.length) sub.alineas.push(ma[1].toLowerCase());
      comSub[num] = true;
      incluir(num, sub);
    }
    leiCitacoesNoTexto(f).forEach((c) => {
      /* o artigo que teve uma unidade lida acima não pode ser revogado por inteiro;
       * citação com endereço interno também nunca vira revogação do artigo inteiro. */
      if (comSub[c.num] || (c.incisos || []).length || (c.paragrafos || []).length || (c.alineas || []).length) return;
      /* outra lei ("Revoga-se o art. 5º da Lei 123/2000") não é o alvo */
      if (c.rotulo && alvo && !leiRotuloEhDaLei(c.rotulo, alvo)) return;
      incluir(c.num, null);
    });
  });
}

/* o rótulo citado ("Lei Complementar nº 015") é a lei-alvo? */
function leiRotuloEhDaLei(rotulo, l) {
  const k = leiRotuloChave(rotulo);
  if (k.local) return leisConstLocais(k, [l]).length === 1;
  if (k.especie === "constituicao") return leiEspecieNorm(l.especie) === "cf" && !leiConstLocalDaLei(l);
  if (k.numero && l.numero) return leiNumeroNorm(k.numero) === leiNumeroNorm(l.numero);
  return false;
}

/* a lei alteradora fala DESTA lei? ("Lei Complementar nº 015 de 05 de janeiro de 2009") */
function leiAlteradoraCitaLei(texto, l) {
  if (!l || !l.numero) return true;
  const n = leiNumeroNorm(l.numero);
  const re = /(?:Lei(?:\s+Complementar)?|LC|Decreto(?:-Lei)?|Emenda\s+Constitucional|EC|(?:Resolu[çc][ãa]o|Instru[çc][ãa]o\s+Normativa|Portaria)(?:\s+[A-Z]{2,12})?)\s*n?[ºo°.]?\s*0*([\d.]+)/gi;
  let m;
  const s0 = String(texto || "").slice(0, 60000);
  /* O TÍTULO PRÓPRIO ("EMENDA CONSTITUCIONAL Nº 132, DE...") NÃO É CITAÇÃO — é a lei se apresentando, não
   * citando outra. Sem cortar essa parte, reabrir a MESMA lei salva como "lei que altera" (guardada via
   * "guardar também o texto da lei que altera") e colar o texto dela de novo fazia o app achar que ela
   * "cita a si mesma" pelo próprio título — e o aviso de "esse texto não fala desta lei" nunca disparava
   * (caso real: "Emenda Constitucional 132/2023" salva como lei própria, atualizada com a EC 132 de novo).
   * A citação de verdade do alvo sempre aparece a partir do primeiro "Art. 1º" (ementa às vezes cita antes,
   * mas o corpo do Art. 1º sempre repete: "A Lei Complementar nº 015 ... passa a vigorar ..."). */
  const primeiroArt = s0.search(/\bArt\.?\s*1[ºo°]?\b/);
  const s = primeiroArt >= 0 ? s0.slice(primeiroArt) : s0;
  while ((m = re.exec(s)) !== null) {
    if (leiNumeroNorm(m[1]) === n) return true;
  }
  return false;
}

/* a data da alteração mais recente já aplicada a um artigo */
function leiDataUltimaAlteracao(l, num) {
  const a = ((l && l.alteracoes) || {})[num];
  if (!a) return "";
  const h = a.historico || [];
  return h.map((x) => x.dataLei || "").filter(Boolean).sort().pop() || a.dataLei || "";
}

/* AS MUDANÇAS que a lei alteradora propõe, prontas para a tela de decidir.
 * Cada item: { num, numCru, tipo: mudou|novo|revogado, antigo, novo, parcial,
 * problemas[], fonteItem, dataLei, aceito:false, recusado:false, alertas[] }. */
function leiItensDaAlteradora(l, par) {
  const efetivos = leiArtigosEfetivos(l);
  const porNum = {};
  efetivos.forEach((a) => { if (!porNum[a.num]) porNum[a.num] = a; });
  /* (19.36.0) A REDAÇÃO GRAVADA É DE OUTRO ARTIGO: antes desta versão, "Art. 343- A. As taxas…" (LC 145/2024)
   * era lido como art. 343 de caput "A. As taxas…" — e quem aceitou ficou com o texto do 343-A POR CIMA do 343
   * ("Art. 343. A. As taxas…"). Se a lei alteradora traz justamente o 343-A, a mescla parte da redação ORIGINAL
   * do 343 (o que estava antes da troca) e o item avisa: aceitar devolve o 343 ao lugar certo. */
  const trocados = {};
  Object.keys(porNum).forEach((num) => {
    const a = porNum[num];
    if (!a.alterado || !a.textoOriginal) return;
    const m = String(a.texto || "").match(/^\s*Art\.?\s*\d{1,4}[ºo°]?\s*\.\s*([A-Z])\s*[.\-–]\s/);
    if (!m) return;
    const irmao = leiNumNormal(num + "-" + m[1]);
    if (!(par.blocos || []).some((b) => b.num === irmao)) return;
    trocados[num] = { irmao: num + "-" + m[1], fonte: a.fonteAlteracao || "" };
    porNum[num] = Object.assign({}, a, { texto: a.textoOriginal, alterado: false });
  });
  const correndo = {};                 /* o texto de cada artigo, conforme as alterações já lidas */
  const itens = [];
  const porItem = {};
  const item = (num, numCru) => {
    if (!porItem[num]) {
      const base = porNum[num] && !porNum[num].revogado ? porNum[num].texto : "";
      porItem[num] = { num, numCru, tipo: base ? "mudou" : "novo", antigo: base, novo: base, parcial: false,
        problemas: [], fonteItem: par.curto, dataLei: par.dataLei, aceito: false, recusado: false, blocos: 0 };
      itens.push(porItem[num]);
    }
    return porItem[num];
  };
  par.blocos.forEach((b) => {
    /* "Art. 383 (Revogado)": revogação do artigo inteiro — só se ele existe na lei gravada */
    if (b.bloco.revogado) {
      if (!porNum[b.num] && !porItem[b.num]) { par.avisos.push({ k: "revogar_ausente", texto: "art. " + b.numCru }); return; }
      const rv = item(b.num, b.numCru);
      rv.tipo = "revogado"; rv.novo = "";
      return;
    }
    const it = item(b.num, b.numCru);
    const base = correndo[b.num] !== undefined ? correndo[b.num] : it.antigo;
    it.blocos++;
    if (!b.bloco.parcial) {
      /* o artigo VEM INTEIRO: é a nova redação, sem mesclar */
      const L = [{ tipo: "caput", chave: "caput", rotulo: "", texto: b.bloco.caputTexto, nivel: 0 }].concat(
        b.bloco.unidades.filter((u) => u.acao !== "omitido").map((u) => ({ tipo: u.tipo, chave: u.chave,
          rotulo: u.rotulo, texto: u.texto + (par.curto ? (u.acao === "ac" ? " (Incluído por " : " (Redação dada por ") + par.curto + ")" : ""),
          nivel: u.nivel })));
      L[0].texto = L[0].texto + (par.curto && L[0].texto ? " (Redação dada por " + par.curto + ")" : "");
      correndo[b.num] = leiMontarArtigo("Art. " + b.numCru + ".", L);
      return;
    }
    it.parcial = true;
    if (!base) {
      /* só partes de um artigo que a lei gravada NÃO tem */
      const r = leiMesclarFragmento("Art. " + b.numCru + ".", b.bloco, { fonte: par.curto, prefixo: "Art. " + b.numCru + "." });
      correndo[b.num] = r.texto;
      it.problemas.push({ k: "artigo_sem_base", unidade: "" });
      return;
    }
    const r = leiMesclarFragmento(base, b.bloco, { fonte: par.curto });
    correndo[b.num] = r.texto;
    r.problemas.forEach((p) => it.problemas.push(p));
  });
  Object.keys(correndo).forEach((n) => { porItem[n].novo = correndo[n]; });

  /* as ordens de revogar */
  par.revogacoes.forEach((rv) => {
    const a = porNum[rv.num];
    if (!a && !porItem[rv.num]) { par.avisos.push({ k: "revogar_ausente", texto: "art. " + rv.num }); return; }
    const it = item(rv.num, (a && a.numCru) || rv.num);
    if (!rv.unidade) { it.tipo = "revogado"; it.novo = ""; return; }
    const achadas = leiAcharUnidades(it.novo || it.antigo, rv.unidade);
    /* com inciso + alínea, a busca devolve o caminho inteiro; revoga-se a unidade
     * MAIS ESPECÍFICA, nunca o inciso pai (LC 95: alínea i do inciso I do art. 248). */
    const un = achadas[achadas.length - 1];
    if (!un) { it.problemas.push({ k: "nao_achou", unidade: "o dispositivo a revogar" }); return; }
    const r = leiMesclarFragmento(it.novo || it.antigo, { caputTexto: "", caputAcao: "omitido", parcial: true,
      unidades: [{ tipo: un.tipo, chave: un.chave, rotulo: un.rotulo, texto: "", acao: "rev", nivel: un.nivel,
        valor: un.valor, sufixo: un.sufixo, unico: un.unico }] }, { fonte: par.curto });
    it.novo = r.texto; it.parcial = true;
  });

  itens.sort((x, y) => leiNumOrdem(x.num) - leiNumOrdem(y.num));
  itens.forEach((it) => {
    /* (19.35.0) o "(AC)" de um dispositivo que JÁ EXISTE com o mesmo texto não é conflito: é a mesma lei
     * aplicada de novo. Com o artigo idêntico ao vigente, o "já existia" não diz nada — o item é "já aplicada" */
    /* "igual" ignora a nota de vigência: o "(Incluído por LC 95/2022)" que a mescla pendura no § que já estava lá
     * não é conteúdo novo */
    const soNota = (x) => String(x || "").replace(/\((?:Reda[çc][ãa]o dada|Inclu[íi]d[oa]|Acrescid[oa]|Renumerad[oa])[^)]*\)/gi, "")
      .replace(/\((?:NR|AC)\)/gi, "").replace(/\s+/g, " ").trim();
    const igual = it.novo === it.antigo || (!!it.antigo && soNota(it.novo) === soNota(it.antigo));
    if (it.tipo !== "revogado" && igual) it.problemas = it.problemas.filter((p) => p.k !== "ja_existia");
    const al = [];
    if (trocados[it.num]) {
      /* o "como está" mostra o que está GRAVADO hoje (o texto trocado), para a pessoa ver o que sai */
      it.base = it.antigo;
      it.antigo = (efetivos.filter((a) => a.num === it.num)[0] || {}).texto || it.antigo;
      al.push({ k: "base_trocada", sev: "alerta", a: it.numCru, b: trocados[it.num].irmao, f: trocados[it.num].fonte });
    }
    if (it.parcial) al.push({ k: "parcial", sev: "info" });
    it.problemas.forEach((p) => al.push({ k: p.k, sev: "alerta", u: p.unidade, trecho: p.trecho || "", atual: p.atual || "" }));
    const ult = leiDataUltimaAlteracao(l, it.num);
    if (ult && it.dataLei && it.dataLei < ult) al.push({ k: "fora_ordem", sev: "alerta", d1: it.dataLei, d2: ult });
    if (it.tipo === "revogado") al.push({ k: "revogado_pela_lei", sev: "info" });
    else if (igual && !it.problemas.length) al.push({ k: "sem_efeito", sev: "aviso" });
    /* a nota "(Redação dada por LC 145/2024)" acrescentada pela mescla não conta como número que mudou */
    const semNota = (x) => String(x).replace(/\((?:Reda[çc][ãa]o dada|Inclu[íi]do|Revogado)[^)]*\)/gi, "")
      .replace(/§+\s*\d{1,3}[ºo°]?(?:-[A-Z])?/g, "");        /* o rótulo do parágrafo também não é "número que mudou" */
    const base = (it.tipo === "revogado" || igual) ? [] : leiAlertasDaMudanca(
      { tipo: it.tipo, antigo: semNota(it.antigo), novo: semNota(it.novo), num: it.num }, {}).filter((a) => a.k !== "so_anotacao" && a.k !== "menor" && a.k !== "outro");
    it.alertas = al.concat(base);
  });
  /* os ANEXOS que a lei substitui ou revoga entram como itens (depois dos artigos) */
  const ax = leiItensDeAnexos(l, par);
  ax.itens.forEach((x) => itens.push(x));
  itens.forEach((it) => { it.seguro = !(it.alertas || []).some((a) => a.sev === "alerta" || a.sev === "aviso"); });
  itens.avisos = par.avisos.concat(ax.avisos);
  return itens;
}

/* =====================================================================
 * ANEXOS — tabelas que uma lei substitui, revoga ou cria
 *
 * O CASO REAL. A LC 145/2024 diz "Ficam substituídos os Anexos VI, VII e XV"
 * e "Fica revogado o Anexo XI"; o texto dos anexos novos vem NO FIM da própria
 * lei alteradora, cada um com o número dela ("ANEXO I") e, logo abaixo, o do
 * Anexo do Código que ele substitui ("Anexo VI"). Tabela não se mescla por
 * linha: o Anexo novo SUBSTITUI o antigo (ou o revoga), e a pessoa vê os dois
 * textos antes de aceitar. O Anexo antigo fica guardado (textoOriginal) e o
 * histórico registra qual lei mexeu nele.
 *
 * Os anexos de uma lei ficam em `l.anexos` ({titulo, texto, …}), separados do
 * texto dos artigos (ver leiPreprocessar).
 * ===================================================================== */
function leiRomanoDoAnexo(s) {
  const m = String(s || "").match(/anexo\s+([IVXLCDM]{1,8}|\d{1,3}|[úu]nico)\b/i);
  return m ? m[1].toUpperCase() : "";
}

/* Os anexos de um texto, prontos para uma lei alteradora: junta o título
 * PRÓPRIO ("ANEXO I", sozinho numa linha) ao anexo-alvo que vem logo abaixo
 * ("Anexo VI" + a tabela). Devolve {texto: o texto SEM os anexos, anexos:
 * [{proprio, alvo, titulo, texto}]}. */
function leiAnexosDaAlteradora(texto) {
  const r = leiPreprocessar(texto);
  const dec = {};
  r.mudancas.forEach((m) => { dec[m.id] = m.grupo === "anexo" ? "separar" : false; });
  const ap = leiAplicarPreprocesso(texto, r.mudancas, dec);
  const brutos = ap.anexos.slice();
  const out = [];
  for (let i = 0; i < brutos.length; i++) {
    const a = brutos[i];
    const soTitulo = String(a.texto || "").replace(/\s+/g, " ").trim().length <= String(a.titulo || "").length + 12;
    if (soTitulo && brutos[i + 1]) {
      const b = brutos[i + 1];
      out.push({ proprio: a.titulo, alvo: leiRomanoDoAnexo(b.titulo) || leiRomanoDoAnexo(b.texto.split("\n")[0]),
        titulo: b.titulo, texto: b.texto });
      i++;
    } else {
      /* "ANEXO I" + "Anexo VI" na 1ª ou 2ª linha do próprio texto */
      const linhas = String(a.texto || "").split("\n").map((x) => x.trim()).filter(Boolean);
      const alvo = linhas.slice(1, 3).map(leiRomanoDoAnexo).filter(Boolean)[0] || "";
      out.push({ proprio: a.titulo, alvo, titulo: a.titulo, texto: a.texto });
    }
  }
  return { texto: ap.texto, anexos: out };
}

/* "Ficam substituídos os Anexos VI, VII e XV" → {acao:"substituir", alvos:["VI","VII","XV"]} */
function leiOrdemDeAnexo(frase) {
  const f = String(frase || "");
  if (!/\banexos?\b/i.test(f)) return null;
  const m = f.match(/anexos?\s+((?:[IVXLCDM]{1,8}|\d{1,3})(?:\s*(?:,|\be\b|\ba\b|\bao\b)\s*(?:[IVXLCDM]{1,8}|\d{1,3}))*)\b/i);
  if (!m) return null;
  /* "VI, VII e XV" e também a faixa "VI a VIII" (= VI, VII e VIII) */
  const alvos = [];
  const reAlvo = /([IVXLCDM]{1,8}|\d{1,3})(?:\s+(?:a|ao|até)\s+([IVXLCDM]{1,8}|\d{1,3}))?/gi;
  let ma;
  while ((ma = reAlvo.exec(m[1])) !== null) {
    const x = ma[1].toUpperCase(), y = ma[2] ? ma[2].toUpperCase() : "";
    const romano = /^[IVXLCDM]+$/.test(x);
    const vx = romano ? leiRomanoValor(x) : Number(x);
    const vy = !y ? 0 : (/^[IVXLCDM]+$/.test(y) ? leiRomanoValor(y) : Number(y));
    if (y && vx > 0 && vy > vx && vy - vx < 40) {
      for (let k = vx; k <= vy; k++) alvos.push(romano ? leiValorRomano(k) : String(k));
    } else { alvos.push(x); if (y) alvos.push(y); }
  }
  if (!alvos.length) return null;
  let acao = "alterar";
  if (/revog/i.test(f)) acao = "revogar";
  else if (/substitu|nova\s+reda|passa(?:m|rá|rão)?\s+a\s+vigorar/i.test(f)) acao = "substituir";
  else if (/inclu|acrescent/i.test(f) && !/subitem|item\b/i.test(f)) acao = "incluir";
  return { acao, alvos, texto: f.replace(/\s+/g, " ").trim().slice(0, 160) };
}

function leiAnexoDaLei(l, romano) {
  return ((l && l.anexos) || []).filter((a) => leiRomanoDoAnexo(a.titulo) === romano)[0] || null;
}

/* Os itens de ANEXO que a lei alteradora propõe. Cada um: {num:"ANEXO:VI", rotulo:"Anexo VI",
 * tipo: anexo_subst|anexo_rev, antigo, novo, alertas[]}. Ordens que não têm o texto do anexo
 * novo, e as que só ALTERAM uma linha do anexo, viram aviso — nunca item que apagaria tabela. */
function leiItensDeAnexos(l, par) {
  const itens = [];
  const avisos = [];
  (par.ordensAnexo || []).forEach((o) => {
    o.alvos.forEach((rom, idx) => {
      const base = leiAnexoDaLei(l, rom);
      if (o.acao === "revogar") {
        itens.push({ num: "ANEXO:" + rom, numCru: rom, rotulo: "Anexo " + rom, tipo: "anexo_rev",
          antigo: base ? base.texto : "", novo: "", parcial: false, problemas: [], fonteItem: par.curto,
          dataLei: par.dataLei, aceito: false, recusado: false,
          alertas: base ? [{ k: "anexo_revogar", sev: "aviso" }] : [{ k: "anexo_sem_base", sev: "alerta" }] });
        return;
      }
      if (o.acao !== "substituir" && o.acao !== "incluir") { avisos.push({ k: "anexo", texto: o.texto }); return; }
      const novos = par.anexos || [];
      /* 1º: alvo explícito ("ANEXO I" / "Anexo VI"); 2º: o próprio número
       * ("ANEXO VII (NR)"); 3º: posição, só quando não há bloco estranho.
       * Assim um Anexo I parcial não desloca VII, VIII… da LC 95/2022. */
      const novo = novos.filter((a) => a.alvo === rom)[0]
        || novos.filter((a) => !a.alvo && leiRomanoDoAnexo(a.proprio) === rom)[0]
        || (novos.length === o.alvos.length && !novos.some((a) => a.alvo) ? novos[idx] : null);
      if (!novo) { avisos.push({ k: "anexo_sem_texto", texto: "Anexo " + rom }); return; }
      itens.push({ num: "ANEXO:" + rom, numCru: rom, rotulo: "Anexo " + rom, tipo: "anexo_subst",
        antigo: base ? base.texto : "", novo: novo.texto, parcial: false, problemas: [],
        fonteItem: par.curto, dataLei: par.dataLei, aceito: false, recusado: false,
        alertas: base ? [{ k: "anexo_tabela", sev: "info" }] : [{ k: "anexo_sem_base", sev: "alerta" }] });
    });
  });
  return { itens, avisos };
}

/* Aplica UM item de anexo aceito à lista de anexos da lei e devolve a lista NOVA (não muda a
 * recebida). O anexo antigo nunca se perde: fica em textoOriginal; o histórico diz qual lei mexeu. */
function leiAplicarAnexo(anexos, item, ctx) {
  const rom = String((item && item.num) || "").replace(/^ANEXO:/, "");
  const c = ctx || {};
  const lista = (anexos || []).map((a) => Object.assign({}, a));
  let i = -1;
  lista.forEach((a, k) => { if (i < 0 && leiRomanoDoAnexo(a.titulo) === rom) i = k; });
  if (i < 0) { lista.push({ titulo: "ANEXO " + rom, texto: "" }); i = lista.length - 1; }
  const a = lista[i];
  const hist = Array.isArray(a.historico) ? a.historico.slice() : [];
  hist.push({ fonte: c.fonte || "", data: c.data || "", dataLei: item.dataLei || "", tipo: item.tipo });
  if (String(a.texto || "").trim() && a.textoOriginal === undefined) a.textoOriginal = a.texto;
  if (item.tipo === "anexo_rev") a.revogado = true;
  else { a.texto = String(item.novo || ""); a.revogado = false; }
  const fontes = [];
  hist.forEach((h) => { if (h.fonte && fontes.indexOf(h.fonte) < 0) fontes.push(h.fonte); });
  a.fonteAlteracao = fontes.join("; ");
  a.historico = hist;
  return lista;
}

/* =====================================================================
 * A NUMERAÇÃO DOS ARTIGOS TEM DE SER UMA SEQUÊNCIA
 *
 * É a prova dos nove do leitor: lida certa, a lei tem números que sobem de
 * um em um. Um número ISOLADO (o "Art. 16" de uma remissão), um SALTO (parte
 * do texto faltando ou artigo lido como texto) ou uma VOLTA (artigo colado
 * dentro de outro, texto repetido) quase sempre é o LEITOR errando, não a
 * lei. Isto só CRITICA — devolve os problemas para a tela mostrar; nunca
 * corrige. Lei legítima também salta (artigo vetado, ADCT que recomeça):
 * por isso cada problema tem gravidade, e só os graves abrem a conferência
 * sozinhos.
 *   isolado   grave    um número entre vizinhos que combinam entre si
 *   volta     grave    o número desce (fora do recomeço em 1 ou 2)
 *   salto     grave    faltam 3 ou mais números numa lei quase contínua;
 *                      leve se faltam 1 ou 2, ou se o texto é um RECORTE
 *   recomeco  leve     desce e recomeça em 1 ou 2 (ADCT, Anexos)
 *
 * RECORTE: quem cola só os artigos que interessam (1, 2, 3, 9, 11, 35, 115)
 * tem saltos de propósito. Quando os artigos presentes cobrem menos de 60%
 * do intervalo entre o primeiro e o último número, o texto é tratado como
 * recorte e os saltos viram avisos leves. Número isolado e volta continuam
 * graves em qualquer caso: esses são o sinal clássico de leitor errado.
 * ===================================================================== */
/* Os TRECHOS de uma lei: o corpo e cada ATO de topo (o ADCT). Cada trecho tem a sua numeração, que
 * recomeça no art. 1º — isso é esperado, e por isso a numeração é conferida trecho a trecho. */
function leiTrechosDaLei(artigos) {
  const trechos = [];
  (artigos || []).forEach((a) => {
    const ato = /^ATO\|/.test(a.divisaoId || "");
    const chave = ato ? String(a.divisaoId).split(">")[0] : "";
    const ult = trechos[trechos.length - 1];
    if (ult && ult.chave === chave) ult.artigos.push(a);
    else trechos.push({ chave, rotulo: ato ? String((a.caminho || [])[0] || "") : "", artigos: [a] });
  });
  return trechos;
}

/* =====================================================================
 * COMO A LEI VAI FICAR (v19.24.0)
 *
 * O PEDIDO: "destaque visual mais claro das divergências". A revisão da colagem mostrava o que ia MUDAR, linha a
 * linha, mas não o RESULTADO — e era no resultado que o erro da LC 15/2009 de Caruaru se via: o último artigo com 11
 * mil linhas de tabela dentro, 8 anexos onde havia 16. Esta função lê o texto como ficaria (com as escolhas de agora)
 * e devolve a estrutura e as conferências, cada uma com gravidade:
 *  · grave  — artigo GIGANTE (mais de 15 mil caracteres e 12× a mediana): quase sempre engoliu tabela ou anexo;
 *  · aviso  — anexo REPETIDO (o mesmo número duas vezes);
 *  · leve   — anexo FALTANDO na sequência (pode ser revogado — confira), linhas de LETRAS ESPAÇADAS que sobraram.
 * A numeração dos artigos continua com a crítica própria (leiNumeracao). Pura: não mexe em nada.
 * ===================================================================== */
function leiRomanoInt(r) {
  const v = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  const x = String(r || "").toUpperCase();
  if (/^\d+$/.test(x)) return Number(x);
  if (!/^[IVXLCDM]+$/.test(x)) return 0;
  let t = 0;
  for (let i = 0; i < x.length; i++) { const a = v[x[i]], b = v[x[i + 1]] || 0; t += a < b ? -a : a; }
  return t;
}
function leiIntRomano(n) {
  const T = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let r = "", k = n;
  T.forEach(([v, sy]) => { while (k >= v) { r += sy; k -= v; } });
  return r;
}

/* =====================================================================
 * (19.235.0) A ÁRVORE DA LEI, CONFERIDA ANTES DE GRAVAR
 *
 * A leitura (leiLerLei) já monta a lei como árvore — divisões e, nelas, os artigos com as suas linhas (parágrafos,
 * incisos, alíneas). As conferências de antes olhavam a numeração dos ARTIGOS, os anexos e o tamanho. Faltava olhar
 * DENTRO da árvore, onde a cópia ruim também deixa marca:
 *  · artigo_vazio  — só o número ("Art. 5º" e logo o Art. 6º), sem estar revogado ou vetado: o texto dele se perdeu ou
 *                    foi parar em outro artigo;
 *  · dispositivos  — dentro de um artigo, o parágrafo, o inciso ou a alínea que PULA (II → IV) ou REPETE (II, II): o
 *                    pulo é leve (a fonte pode ter tirado o revogado); a repetição é aviso (redação antiga que ficou);
 *  · divisao_ordem — CAPÍTULO III depois do I, dentro do mesmo TÍTULO (o número conta de novo em cada divisão de cima);
 *  · moldura_site  — linha com cara de site (telefone 0800, login, senha, cookies, privacidade) que escapou: é a rede de
 *                    segurança da leitura pela estrutura do HTML (leiHtmlBlocoDaLei).
 * Cada item traz a linha (para o "ver" e para o pedido à IA) e exemplos. Nada é mudado: só apontado.
 * ===================================================================== */
const LEI_RE_PARAGRAFO_DISP = /^\s*§\s*(\d{1,3})\s*[ºo°]?(\s*-\s*[A-Z])?(?![\d])/;
const LEI_RE_INCISO_DISP = /^\s*([IVXLCDM]{1,8})(\s*-\s*[A-Z](?![a-zà-ú]))?\s*[-–—]\s*\S/;
const LEI_RE_ALINEA_DISP = /^\s*([a-z])\)\s*\S/;
function leiConferirArvore(texto, arts) {
  const out = [];
  const A = arts || [];
  /* artigo só com o número */
  /* o corpo já vem sem o "Art. N"; sai só o sufixo de letra que sobrar ("-A.") — não a primeira letra do texto ("Um.") */
  const vazios = A.filter((a) => !a.revogacao && !/[A-Za-zÀ-ú]{2}/.test(String(a.corpo || "").replace(/^\s*[-–—]\s*[A-Z](?![A-Za-zÀ-ú])[.\s:–—-]*/, "")));
  if (vazios.length) out.push({ gravidade: "aviso", tipo: "artigo_vazio", n: vazios.length, lista: vazios.slice(0, 8).map((a) => a.numCru || a.num), linha: vazios[0].linha });
  /* (19.238.1) o que está ENTRE ASPAS é de outra lei: os §§ citados com "......" no lugar dos que não mudam (o § 1º e
   * depois o § 5º), o TÍTULO I da LC 214 citado no meio da LC 227 — não são saltos nem divisões fora de ordem desta lei */
  let citadas = new Set();
  try { citadas = leiLerCitacoes(String(texto || "").split("\n")).citadas; } catch (e) { citadas = new Set(); }
  /* dentro de cada artigo: § e incisos e alíneas em sequência */
  const probs = [];
  A.forEach((a) => {
    const L = String(a.texto || "").split("\n");
    let par = 0, inc = 0, ali = 0;
    const nota = (tipo, rot, de, para, k) => probs.push({ tipo, art: a.numCru || a.num, rot, de, para, linha: a.linha + k });
    L.forEach((x, k) => {
      if (/^\s*\(/.test(x)) return;                                  /* nota de redação */
      if (citadas.has(a.linha + k)) return;
      let m = x.match(LEI_RE_PARAGRAFO_DISP);
      if (m && k > 0) {
        if (!m[2]) { const v = Number(m[1]); if (v === par) nota("repetido", "§", par, v, k); else if (v > par + 1 && par > 0) nota("salto", "§", par, v, k); if (v > par) par = v; }
        inc = 0; ali = 0;
        return;
      }
      if (/^\s*Par[áa]grafo\s+[úu]nico/i.test(x)) { inc = 0; ali = 0; return; }
      m = x.match(LEI_RE_INCISO_DISP);
      if (m && !m[2]) {
        const v = leiRomanoInt(m[1]);
        if (v) {
          if (v === 1) inc = 1;
          else if (v === inc) nota("repetido", "inciso", leiIntRomano(inc), m[1], k);
          else if (v > inc + 1 && inc > 0) { nota("salto", "inciso", leiIntRomano(inc), m[1], k); inc = v; }
          else if (v > inc) inc = v;
          ali = 0;
          return;
        }
      }
      m = x.match(LEI_RE_ALINEA_DISP);
      if (m) {
        const v = m[1].charCodeAt(0) - 96;
        if (v === 1) ali = 1;
        else if (v === ali) nota("repetido", "alínea", m[1], m[1], k);
        else if (v > ali + 1 && ali > 0) { nota("salto", "alínea", String.fromCharCode(96 + ali), m[1], k); ali = v; }
        else if (v > ali) ali = v;
      }
    });
  });
  const rep = probs.filter((p) => p.tipo === "repetido"), sal = probs.filter((p) => p.tipo === "salto");
  if (rep.length) out.push({ gravidade: "aviso", tipo: "dispositivos", sub: "repetido", n: rep.length, exemplos: rep.slice(0, 4), linha: rep[0].linha });
  if (sal.length) out.push({ gravidade: "leve", tipo: "dispositivos", sub: "salto", n: sal.length, exemplos: sal.slice(0, 4), linha: sal[0].linha });
  /* as divisões em sequência, contando de novo dentro de cada divisão de cima */
  const NIVEL = { parte: 0, livro: 1, titulo: 2, subtitulo: 2.5, capitulo: 3, secao: 4, subsecao: 5 };
  const ultimo = {};
  const divs = [];
  String(texto || "").split("\n").forEach((x, i) => {
    if (leiCasarArtigo(x) || citadas.has(i + 1)) return;
    const m = x.match(LEI_RE_DIVISAO);
    if (!m) return;
    const tipo = leiTipoDivisao(m[1]).replace(/-/g, "");
    const nv = NIVEL[tipo];
    if (nv == null) return;
    const num = /^[ÚU]NIC/i.test(m[2]) ? 1 : /^\d/.test(m[2]) ? parseInt(m[2], 10) : leiRomanoInt(String(m[2]).replace(/-[A-Z]$/, ""));
    if (!num || /-[A-Z]$/.test(m[2])) { if (num) ultimo[tipo] = num; return; }
    Object.keys(NIVEL).forEach((t) => { if (NIVEL[t] > nv) delete ultimo[t]; });
    const ant = ultimo[tipo] || 0;
    if (num === ant) divs.push({ sub: "repetido", rot: m[1].toUpperCase() + " " + m[2].toUpperCase(), linha: i + 1 });
    else if (num > ant + 1 && ant > 0) divs.push({ sub: "salto", rot: m[1].toUpperCase() + " " + m[2].toUpperCase(), de: ant, linha: i + 1 });
    ultimo[tipo] = num;
  });
  if (divs.length) out.push({ gravidade: "leve", tipo: "divisao_ordem", n: divs.length, exemplos: divs.slice(0, 4), linha: divs[0].linha });
  /* a moldura de site que escapou */
  const site = [];
  String(texto || "").split("\n").forEach((x, i) => { if (x.length <= 200 && LEI_RE_MOLDURA_SITE.test(x)) site.push({ linha: i + 1, texto: x.trim().slice(0, 80) }); });
  if (site.length >= 2) out.push({ gravidade: "aviso", tipo: "moldura_site", n: site.length, exemplos: site.slice(0, 3), linha: site[0].linha });
  return out;
}

function leiComoVaiFicar(texto, anexos, artsProntos) {
  const tx = String(texto || "");
  const arts = artsProntos || leiArtigos(tx);
  const divisoes = {};
  /* (v19.26.0) LIVRO e PARTE são o nível de cima: o mesmo número duas vezes é quase sempre a lista do artigo que os
   * apresenta ("O Código é constituído de 4 Livros: LIVRO I – …;") virando divisão de verdade — e o artigo cortado.
   * Guarda onde cada um aparece (depois de qual artigo) para a pessoa achar. */
  const topo = {};
  let ultimoArt = "";
  tx.split("\n").forEach((x) => {
    const a = leiCasarArtigo(x);
    if (a) { ultimoArt = leiNumNormal(a[1]); return; }
    const m = x.match(LEI_RE_DIVISAO);
    if (!m) return;
    const k = leiTipoDivisao(m[1]);
    divisoes[k] = (divisoes[k] || 0) + 1;
    if (k === "livro" || k === "parte") {
      const ch = m[1].toUpperCase() + " " + m[2].toUpperCase();
      (topo[ch] = topo[ch] || []).push(ultimoArt);
    }
  });
  const conferir = [];
  /* um aviso só, com todas as repetidas (recusar a lista dos 4 LIVROs repetia o mesmo parágrafo 4 vezes) */
  const repetidas = Object.keys(topo).filter((ch) => topo[ch].length > 1).map((ch) => ({ div: ch, n: topo[ch].length, depoisDe: topo[ch] }));
  if (repetidas.length) conferir.push({ gravidade: "aviso", tipo: "divisao_repetida", itens: repetidas });
  const tams = arts.map((a) => String(a.texto || "").length).sort((x, y) => x - y);
  const mediana = tams.length ? tams[Math.floor(tams.length / 2)] : 0;
  const limite = Math.max(15000, mediana * 12);
  /* GRAVE só no exagero (o Art. 523 da LC 15/2009 com o Anexo VI inteiro dentro: 160 mil); entre um e outro é AVISO —
   * o Art. 518 da mesma lei tem 16 mil de verdade (a tabela de multas é dele) */
  const limiteGrave = Math.max(40000, mediana * 30);
  /* (19.238.1) O TAMANHO QUE CONTA É O DO TEXTO PRÓPRIO. O art. 174 da LC 227 "passa a vigorar com as seguintes
   * alterações" e cita dezenas de artigos e dois anexos da LC 214: 169 mil caracteres, quase todos entre aspas — e a
   * revisão dizia "GRAVE: quase sempre é tabela ou anexo que não foi separado". O que está citado é da outra lei e é do
   * artigo mesmo; só o que sobra fora das aspas pode ser a tabela esquecida. */
  const proprio = (a) => {
    const L = String(a.texto || "").split("\n");
    let rs = [];
    try { rs = leiRegioesCitadas(L); } catch (e) { rs = []; }
    if (!rs.length) return L.join("\n").length;
    const fora = {};
    rs.forEach((r) => { for (let k = r.ini; k <= r.fim; k++) fora[k] = true; });
    return L.filter((x, k) => !fora[k]).join("\n").length;
  };
  arts.forEach((a) => {
    const n = proprio(a);
    if (n > limiteGrave) conferir.push({ gravidade: "grave", tipo: "gigante", num: a.num, n });
    else if (n > limite) conferir.push({ gravidade: "aviso", tipo: "longo", num: a.num, n });
  });
  const ax = (anexos || []).map((a) => ({ titulo: String(a.titulo || ""), rom: leiRomanoDoAnexo(a.titulo), revogado: !!a.revogado,
    n: String(a.texto || "").length,
    /* só o título, sem conteúdo (LC 15/2009: a página 295 traz só "ANEXO XVII" — a tabela é imagem no PDF) */
    vazio: !a.revogado && String(a.texto || "").split("\n").slice(1).join(" ").replace(/\s+/g, "").length < 20 }));
  ax.forEach((a, k) => { if (a.vazio) conferir.push({ gravidade: "aviso", tipo: "anexo_vazio", rom: a.rom || "?", pos: k + 1 }); });
  const conta = {};
  ax.forEach((a) => { if (a.rom) conta[a.rom] = (conta[a.rom] || 0) + 1; });
  Object.keys(conta).filter((r) => conta[r] > 1).forEach((r) => conferir.push({ gravidade: "aviso", tipo: "anexo_repetido", rom: r, n: conta[r] }));
  const nums = Object.keys(conta).map(leiRomanoInt).filter(Boolean);
  if (nums.length >= 2) {
    const max = Math.max.apply(null, nums);
    const faltam = [];
    for (let i = 1; i <= max; i++) if (nums.indexOf(i) < 0) faltam.push(leiIntRomano(i));
    if (faltam.length && faltam.length <= 12) conferir.push({ gravidade: "leve", tipo: "anexo_faltando", lista: faltam });
  }
  const espacadas = (tx + "\n" + (anexos || []).map((a) => a.texto || "").join("\n")).split("\n")
    .filter((x) => /^\s*(?:\S ){6,}\S\s*$/.test(x)).length;
  if (espacadas) conferir.push({ gravidade: "leve", tipo: "espacado", n: espacadas });
  const ordem = { grave: 0, aviso: 1, leve: 2 };
  conferir.sort((x, y) => ordem[x.gravidade] - ordem[y.gravidade]);
  return { artigos: arts.length, primeiro: arts.length ? arts[0].num : "", ultimo: arts.length ? arts[arts.length - 1].num : "",
    divisoes, anexos: ax, conferir };
}

function leiNumeracao(artigos) {
  const trechos = leiTrechosDaLei(artigos);
  if (trechos.length <= 1) return leiNumeracaoTrecho(artigos);
  const res = trechos.map((x) => leiNumeracaoTrecho(x.artigos));
  const problemas = [].concat.apply([], res.map((r) => r.problemas));
  return { problemas, graves: problemas.filter((x) => x.gravidade === "grave"), recorte: res.every((r) => r.recorte) };
}

function leiNumeracaoTrecho(artigos) {
  const A = artigos || [];
  const B = A.map((a) => Math.floor(a.ordem / 100));
  /* E: até onde cada item vai — um grupo revogado ("Arts. 12 a 15") cobre a faixa */
  const E = A.map((a, i) => (a.faixaFim && a.faixaFim >= B[i] ? a.faixaFim : B[i]));
  const distintos = {};
  B.forEach((b) => { distintos[b] = true; });
  const faixa = B.length ? Math.max.apply(null, B) - Math.min.apply(null, B) + 1 : 1;
  const recorte = Object.keys(distintos).length / faixa < 0.6;
  const isolado = {};
  for (let i = 1; i < A.length - 1; i++) {
    const vizinhos = B[i + 1] - B[i - 1];
    if (vizinhos >= 0 && vizinhos <= 3
        && Math.abs(B[i] - B[i - 1]) > 3 && Math.abs(B[i] - B[i + 1]) > 3) isolado[i] = true;
  }
  const problemas = [];
  let p = -1;
  A.forEach((a, i) => {
    if (isolado[i]) {
      problemas.push({ tipo: "isolado", gravidade: "grave", num: a.num, numCru: a.numCru,
        linha: a.linha, de: p >= 0 ? A[p].numCru : "", faltam: [], nFaltam: 0 });
      return;
    }
    if (p >= 0) {
      const d = B[i] - E[p];
      if (d >= 2) {
        const faltam = [];
        for (let x = E[p] + 1; x < B[i] && faltam.length < 8; x++) faltam.push(x);
        problemas.push({ tipo: "salto", gravidade: d - 1 >= 3 && !recorte ? "grave" : "leve", num: a.num,
          numCru: a.numCru, linha: a.linha, de: A[p].numCru, faltam, nFaltam: d - 1 });
      } else if (d === 1 && a.ordem % 100 !== 0) {
        /* (19.157.0) ARTIGO COM LETRA SEM O ARTIGO-BASE: depois do 2º vem o 3º-A, sem o 3º. É a assinatura da letra lida
         * errado ("Art. 3º - A Dívida…" lido como 3º-A) — o 3º-A só existe depois do 3º */
        /* num RECORTE (só alguns artigos da lei), faltar o artigo-base é normal: vale como os saltos, leve */
        problemas.push({ tipo: "sem_base", gravidade: recorte ? "leve" : "grave", num: a.num, numCru: a.numCru, linha: a.linha,
          de: A[p].numCru, faltam: [B[i]], nFaltam: 1 });
      } else if (d < 0) {
        const recomeco = B[i] <= 2;
        problemas.push({ tipo: recomeco ? "recomeco" : "volta", gravidade: recomeco ? "leve" : "grave",
          num: a.num, numCru: a.numCru, linha: a.linha, de: A[p].numCru, faltam: [], nFaltam: 0 });
      }
    }
    p = i;
  });
  return { problemas, graves: problemas.filter((x) => x.gravidade === "grave"), recorte };
}

/* =====================================================================
 * MAPA E CONFERÊNCIA DA LEITURA — de uma lei que JÁ está guardada
 *
 * A conferência da colagem (leiPreprocessar, leiNumeracao) só roda na hora de criar ou
 * atualizar. A lei que entrou antes dela — ou que foi colada com o leitor de outra época — não
 * tinha como ser conferida: só o aviso "numeração fora de sequência", sem dizer onde nem por quê.
 * Isto lê o texto GUARDADO (nunca o reescreve) e devolve:
 *   estrutura  a árvore de divisões (leiEstruturaLei) e os artigos;
 *   resumo     quantos artigos, quantas divisões, de que número a que número;
 *   itens      o que conferir, na ordem do texto — cada um com a linha e o artigo:
 *     numeração          os problemas de leiNumeracao (isolado, volta, salto, recomeço);
 *     titulo_no_artigo   linha toda em maiúsculas dentro do artigo: é o cabeçalho de uma
 *                        divisão que o leitor não reconheceu ("SISTEMA TRIBUTÁRIO NACIONAL");
 *     sufixo_sem_base    "178-A" sem 178, com os vizinhos em sequência: o "Art. 178 - A isenção…";
 *     divisao_sem_nome   divisão cujo nome não veio.
 * ===================================================================== */
const LEI_RE_TITULO_SOLTO = /^[\s>*]*[A-ZÀ-Ú][A-ZÀ-Ú ,\-–—]{6,66}[A-ZÀ-Ú]\s*$/;

function leiDiagnosticarLei(texto, opc) {
  const est = leiEstruturaLei(texto, opc);
  const arts = est.artigos;
  const itens = [];
  const existe = {};
  const porLinha = {};
  arts.forEach((a) => { existe[a.num] = true; porLinha[a.linha] = a; });
  const daLinha = (linha) => {
    let ach = null;
    arts.forEach((a) => { if (a.linha <= linha && a.linhaFim >= linha) ach = a; });
    return ach;
  };

  /* (19.238.1) o que está ENTRE ASPAS é de outra lei: o "TÍTULO ÚNICO" que a LC 227 acrescenta à Lei 1.079, os
   * capítulos da LC 214 citados no art. 174 — não são títulos esquecidos dentro do artigo desta lei */
  let citadas = new Set();
  try { citadas = leiLerCitacoes(String(texto || "").split("\n")).citadas; } catch (e) { citadas = new Set(); }
  arts.forEach((a, i) => {
    a.texto.split("\n").forEach((s, k) => {
      if (k === 0 || !s.trim() || !LEI_RE_TITULO_SOLTO.test(s) || leiLerRotulo(s.trim())) return;
      if (citadas.has(a.linha + k)) return;
      itens.push({ tipo: "titulo_no_artigo", gravidade: "aviso", num: a.num, numCru: a.numCru,
        indice: a.indice, linha: a.linha + k, linhaFim: a.linha + k, texto: s.trim().slice(0, 70) });
    });
    const m = a.num.match(/^(\d+)-([A-Z])$/);
    if (m && !existe[m[1]] && arts[i - 1] && arts[i + 1]
        && Math.floor(arts[i - 1].ordem / 100) === Number(m[1]) - 1
        && Math.floor(arts[i + 1].ordem / 100) === Number(m[1]) + 1) {
      itens.push({ tipo: "sufixo_sem_base", gravidade: "aviso", num: a.num, numCru: a.numCru,
        indice: a.indice, linha: a.linha, linhaFim: a.linhaFim, base: m[1] });
    }
  });

  Object.keys(est.nos).forEach((id) => {
    const d = est.nos[id];
    if (d.nome || d.tipo === "DISPOSICOES" || d.tipo === "PARTE" || d.tipo === "ATO") return;
    const prox = arts.filter((a) => a.linha > d.linha)[0] || null;
    itens.push({ tipo: "divisao_sem_nome", gravidade: "leve", rotulo: d.rotulo, nota: d.nota || "", divisaoId: d.id, num: prox ? prox.num : "",
      numCru: prox ? prox.numCru : "", indice: prox ? prox.indice : -1, linha: d.linha, linhaFim: d.linha });
  });

  /* LEI QUE ALTERA OUTRA (a EC 132/2023): os artigos que ela cita vêm soltos no meio dela — o 156-A e o 156-B
   * entre o 1º e o 2º —, então não há sequência a conferir. Sem isto, saíam "faltam 154 artigos depois do 1º"
   * e "a numeração recomeça", que não são defeito de nada. Não viram aviso — mas a pessoa pode querer ver: o que
   * a conferência normal apontaria vai em `numeracaoInfo`, sempre "leve", para a tela mostrar RECOLHIDO como
   * informação. */
  const alteradora = leiEhAlteradora(texto);
  const numReal = arts.length >= 8 ? leiNumeracao(arts) : { problemas: [], graves: [], recorte: false };
  const num = alteradora ? { problemas: [], graves: [], recorte: false } : numReal;
  const comIndice = (p) => {
    const a = porLinha[p.linha] || daLinha(p.linha);
    return Object.assign({}, p, { indice: a ? a.indice : -1, linhaFim: a ? a.linhaFim : p.linha });
  };
  /* (19.157.0) o "sem_base" da numeração não entra aqui: no mapa, o "sufixo_sem_base" (logo acima) já aponta o mesmo,
   * com os vizinhos conferidos */
  num.problemas.forEach((p) => { if (p.tipo !== "sem_base" || !itens.some((x) => x.tipo === "sufixo_sem_base" && x.linha === p.linha)) itens.push(comIndice(p)); });
  const numeracaoInfo = alteradora ? numReal.problemas.map((p) => Object.assign(comIndice(p), { gravidade: "leve" })) : [];

  itens.sort((x, y) => x.linha - y.linha);
  /* o resumo fala do CORPO da lei e, à parte, de cada ATO de topo (ADCT): "1º a 250" e "1º a 138", e
   * não um "1º a 138" que mistura os dois */
  const trechos = leiTrechosDaLei(arts);
  const corpo = trechos.filter((x) => !x.chave)[0] || trechos[0] || null;
  const atos = trechos.filter((x) => x.chave).map((x) => ({ rotulo: x.rotulo, n: x.artigos.length,
    de: x.artigos[0].numCru, ate: x.artigos[x.artigos.length - 1].numCru }));
  const porTipo = {};
  Object.keys(est.nos).forEach((id) => { porTipo[est.nos[id].tipo] = (porTipo[est.nos[id].tipo] || 0) + 1; });
  return {
    estrutura: est,
    itens,
    ajustes: est.ajustes || [],
    alteradora,
    numeracaoInfo,
    numeracao: num,
    resumo: {
      artigos: arts.length,
      divisoes: Object.keys(est.nos).length,
      porTipo,
      de: corpo ? corpo.artigos[0].numCru : "",
      ate: corpo ? corpo.artigos[corpo.artigos.length - 1].numCru : "",
      atos,
      graves: itens.filter((x) => x.gravidade === "grave").length,
    },
  };
}

/* =====================================================================
 * COMPARAR A VERSÃO GRAVADA COM UMA NOVA — e ajudar a decidir
 *
 * Os tipos de erro que a comparação por número pode cometer, e o que a
 * cada um se faz (cada item leva a lista `alertas`, que a tela mostra ANTES
 * de a pessoa aceitar ou recusar):
 *   · "mudou" que é só formatação (aspas, travessão, º, espaço)  → não é
 *     listado; conta-se à parte (soFormatacao).
 *   · "mudou" que é só a nota de vigência ("Redação dada pela…")  → alerta
 *     informativo `so_anotacao`.
 *   · o texto novo é bem menor / quase outro artigo / traz "[...]" /
 *     é um número isolado fora da sequência                       → alerta.
 *   · "revogado" porque o artigo NÃO APARECEU no texto novo — o erro mais
 *     caro: numa colagem incompleta viram centenas. Só existe no modo
 *     "considerar a lei inteira" (ausentes = "revogar").
 * ===================================================================== */
function leiNormalizaComparacao(s) {
  return String(s == null ? "" : s)
    .replace(LEI_RE_INVISIVEIS, "")
    .replace(/ /g, " ")
    .replace(/[“”«»„]/g, '"').replace(/[‘’]/g, "'")
    .replace(/[–—−]/g, "-")
    .replace(/(\d)\s*[°ª]/g, "$1º")
    .replace(/§\s+(\d)/g, "§$1")
    .replace(/\s+([.,;:)])/g, "$1")
    .replace(/\(\s+/g, "(")
    .replace(/\s+/g, " ").trim();
}

/* =====================================================================
 * LADO A LADO, LINHA A LINHA — a conferência dos dois textos INTEIROS
 *
 * Função pura (sem tela). Compara as linhas pela forma NORMALIZADA (aspas, travessão, espaço de
 * sobra não são "alteração"), ignora linhas em branco (mas guarda o número original de cada uma)
 * e devolve as linhas alinhadas: igual | mudou | so_antigo | so_novo.
 *
 * O ALGORITMO NÃO PODE SER O(n·m): a Constituição inteira (~10 mil linhas) contra uma emenda de
 * 1,3 mil daria dezenas de milhões de células. Tira prefixo/sufixo comum, ancora nas linhas ÚNICAS
 * que aparecem nos dois lados (estilo "patience"), e só faz LCS completo nos vãos pequenos.
 * ===================================================================== */
function leiDiffLinhas(antigo, novo) {
  const prep = (txt) => {
    const out = [];
    String(txt == null ? "" : txt).split(/\r?\n/).forEach((raw, i) => {
      const k = leiNormalizaComparacao(raw);
      if (k) out.push({ n: i + 1, raw: raw.replace(/\s+$/, ""), k });
    });
    return out;
  };
  const A = prep(antigo), B = prep(novo);
  const ops = [];   /* {t:"=", a, b} | {t:"-", a} | {t:"+", b} */
  const igual = (i, j) => { ops.push({ t: "=", a: i, b: j }); };

  function vao(aLo, aHi, bLo, bHi) {
    while (aLo < aHi && bLo < bHi && A[aLo].k === B[bLo].k) { igual(aLo, bLo); aLo++; bLo++; }
    const sufixo = [];
    while (aLo < aHi && bLo < bHi && A[aHi - 1].k === B[bHi - 1].k) { aHi--; bHi--; sufixo.push([aHi, bHi]); }
    meio(aLo, aHi, bLo, bHi);
    for (let s = sufixo.length - 1; s >= 0; s--) igual(sufixo[s][0], sufixo[s][1]);
  }

  function meio(aLo, aHi, bLo, bHi) {
    if (aLo >= aHi) { for (let j = bLo; j < bHi; j++) ops.push({ t: "+", b: j }); return; }
    if (bLo >= bHi) { for (let i = aLo; i < aHi; i++) ops.push({ t: "-", a: i }); return; }
    /* linhas únicas nos dois lados, dentro deste vão */
    const contA = new Map(), contB = new Map();
    for (let i = aLo; i < aHi; i++) contA.set(A[i].k, (contA.get(A[i].k) || 0) + 1);
    for (let j = bLo; j < bHi; j++) contB.set(B[j].k, (contB.get(B[j].k) || 0) + 1);
    const posB = new Map();
    for (let j = bLo; j < bHi; j++) if (contB.get(B[j].k) === 1 && contA.get(B[j].k) === 1) posB.set(B[j].k, j);
    const pares = [];
    for (let i = aLo; i < aHi; i++) { const j = posB.get(A[i].k); if (j !== undefined && contA.get(A[i].k) === 1) pares.push([i, j]); }
    if (pares.length) {
      /* maior subsequência crescente em j (ancoras que não se cruzam) */
      const n = pares.length, tam = new Array(n).fill(1), ant = new Array(n).fill(-1);
      const cauda = [];   /* índices em pares */
      for (let x = 0; x < n; x++) {
        let lo = 0, hi = cauda.length;
        while (lo < hi) { const m = (lo + hi) >> 1; if (pares[cauda[m]][1] < pares[x][1]) lo = m + 1; else hi = m; }
        if (lo > 0) ant[x] = cauda[lo - 1];
        cauda[lo] = x;
      }
      const ancoras = [];
      for (let x = cauda[cauda.length - 1]; x >= 0; x = ant[x]) ancoras.push(pares[x]);
      ancoras.reverse();
      let pa = aLo, pb = bLo;
      ancoras.forEach(([i, j]) => { vao(pa, i, pb, j); igual(i, j); pa = i + 1; pb = j + 1; });
      vao(pa, aHi, pb, bHi);
      return;
    }
    /* sem âncora: LCS completo se couber; senão, tudo sai como removido + adicionado */
    const na = aHi - aLo, nb = bHi - bLo;
    if (na * nb > 4000000) {
      for (let i = aLo; i < aHi; i++) ops.push({ t: "-", a: i });
      for (let j = bLo; j < bHi; j++) ops.push({ t: "+", b: j });
      return;
    }
    const w = nb + 1, tab = new Int32Array((na + 1) * w);
    for (let i = na - 1; i >= 0; i--) for (let j = nb - 1; j >= 0; j--) {
      tab[i * w + j] = A[aLo + i].k === B[bLo + j].k ? tab[(i + 1) * w + j + 1] + 1
        : Math.max(tab[(i + 1) * w + j], tab[i * w + j + 1]);
    }
    let i = 0, j = 0;
    while (i < na && j < nb) {
      if (A[aLo + i].k === B[bLo + j].k) { igual(aLo + i, bLo + j); i++; j++; }
      else if (tab[(i + 1) * w + j] >= tab[i * w + j + 1]) { ops.push({ t: "-", a: aLo + i }); i++; }
      else { ops.push({ t: "+", b: bLo + j }); j++; }
    }
    while (i < na) { ops.push({ t: "-", a: aLo + i }); i++; }
    while (j < nb) { ops.push({ t: "+", b: bLo + j }); j++; }
  }

  vao(0, A.length, 0, B.length);

  /* palavras em comum — para juntar "removida" + "adicionada" vizinhas numa linha ALTERADA */
  const palavras = (k) => new Set(k.toLowerCase().split(/[^a-zà-ú0-9]+/i).filter(Boolean));
  const parecidas = (x, y) => {
    const p = palavras(x), q = palavras(y);
    if (!p.size || !q.size) return 0;
    let c = 0; p.forEach((w) => { if (q.has(w)) c++; });
    return c / (p.size + q.size - c);
  };

  const linhas = [];
  const lado = (L, i) => ({ n: L[i].n, txt: L[i].raw });
  let x = 0;
  while (x < ops.length) {
    if (ops[x].t === "=") {
      const o = ops[x++];
      linhas.push({ tipo: "igual", esq: lado(A, o.a), dir: lado(B, o.b), soFormato: A[o.a].raw.trim() !== B[o.b].raw.trim() });
      continue;
    }
    const dels = [], adds = [];
    while (x < ops.length && ops[x].t !== "=") { (ops[x].t === "-" ? dels : adds).push(ops[x]); x++; }
    let d = 0;
    adds.forEach((ad) => {
      let melhor = -1, nota = 0.4;
      for (let k = d; k < Math.min(dels.length, d + 6); k++) {
        const s = parecidas(A[dels[k].a].k, B[ad.b].k);
        if (s >= nota) { nota = s; melhor = k; }
      }
      if (melhor < 0) { linhas.push({ tipo: "so_novo", esq: null, dir: lado(B, ad.b), soFormato: false }); return; }
      for (; d < melhor; d++) linhas.push({ tipo: "so_antigo", esq: lado(A, dels[d].a), dir: null, soFormato: false });
      linhas.push({ tipo: "mudou", esq: lado(A, dels[melhor].a), dir: lado(B, ad.b), soFormato: false });
      d = melhor + 1;
    });
    for (; d < dels.length; d++) linhas.push({ tipo: "so_antigo", esq: lado(A, dels[d].a), dir: null, soFormato: false });
  }

  const resumo = { iguais: 0, mudadas: 0, soAntigo: 0, soNovo: 0, soFormato: 0 };
  linhas.forEach((l) => {
    if (l.tipo === "igual") { resumo.iguais++; if (l.soFormato) resumo.soFormato++; }
    else if (l.tipo === "mudou") resumo.mudadas++;
    else if (l.tipo === "so_antigo") resumo.soAntigo++;
    else resumo.soNovo++;
  });
  return { linhas, resumo, mesmoTexto: !resumo.mudadas && !resumo.soAntigo && !resumo.soNovo };
}

/* A ESCOLHA POR LINHA do lado a lado: "g" = manter a GRAVADA, "c" = usar a COLADA, "n" = excluir a linha.
 * O padrão é seguir o texto colado: linha alterada -> a colada; só no gravado -> sai (a colada não a tem);
 * só no colado -> entra. */
function leiLadoPadrao(tipo) { return tipo === "so_antigo" ? "n" : "c"; }

/* Monta o texto que segue para a comparação por artigo a partir das linhas e das escolhas
 * (escolhas: { índice-da-linha: "g"|"c"|"n" }). Devolve null quando NENHUMA escolha difere do padrão —
 * quem chama então deixa o texto colado intocado (preserva linhas em branco e formatação de origem). */
function leiLadoTextoFinal(linhas, escolhas) {
  const esc = escolhas || {};
  let fora = 0, mantidas = 0, excluidas = 0;
  const saida = [];
  linhas.forEach((l, i) => {
    const v = esc[i] || leiLadoPadrao(l.tipo);
    if (l.tipo !== "igual" && v !== leiLadoPadrao(l.tipo)) { fora++; if (v === "g") mantidas++; else excluidas++; }
    if (l.tipo === "igual") saida.push(l.dir.txt);
    else if (l.tipo === "mudou") { if (v === "g") saida.push(l.esq.txt); else if (v === "c") saida.push(l.dir.txt); }
    else if (l.tipo === "so_antigo") { if (v === "g") saida.push(l.esq.txt); }
    else if (v === "c") saida.push(l.dir.txt);
  });
  return fora ? { texto: saida.join("\n"), fora, mantidas, excluidas } : null;
}

/* Um número que está sozinho entre vizinhos distantes é remissão que virou
 * "artigo" (ver leiPreprocessar) ou lixo de OCR. Devolve { num: true }. */
function leiForaDaSequencia(artigos) {
  const fora = {};
  const A = artigos || [];
  A.forEach((a, i) => {
    if (i === 0 || i === A.length - 1) return;
    const d1 = Math.abs(a.ordem - A[i - 1].ordem);
    const d2 = Math.abs(a.ordem - A[i + 1].ordem);
    if (d1 > 500 && d2 > 500) fora[a.num] = true;
  });
  return fora;
}

function leiPareceAlteradora(texto) {
  const s = String(texto || "");
  const sinais = [];
  /* (v19.3.0) a fileira de pontos só é TRECHO OMITIDO logo depois da marca do dispositivo ("“Art. 9º ……", "§ 1º ……",
   * "I – ……") ou numa linha só de pontos; a GUIA DE TABELA, com palavras antes dos pontos ("Armazéns e Frigoríficos
   * ........ 86,0", "1. Acupunturista ......", "a) Profissionais autônomos......200,00 UFM"), não é — nos anexos do
   * Código Tributário de Caruaru lido do PDF ela fazia a lei consolidada "parecer uma lei que altera". "[...]" e "(...)"
   * contam sempre. */
  const ehOmissao = (l) => /\[\s*(?:\.{3}|…)\s*\]|\(\s*(?:\.{3}|…)\s*\)/.test(l)
    || /^\s*["“”«]?\s*(?:Art(?:\.|igo)?\s*\d+[ºo°]?(?:\s*-\s*[A-Z])?\.?|§\s*\d+[ºo°]?\.?|Par[áa]grafo\s+[úu]nico\.?|[IVXLCDM]+\s*[-–—.]|[a-z]\s*\)|\d+\s*[-–—.)])\s*(?:\.{5,}|…)/i.test(l)
    || /^[.…\s"“”»]*\.{5,}[.…\s"“”»]*(?:\(\s*(?:NR|AC)\s*\))?\s*$/i.test(l);
  const marcas = s.split("\n").filter(ehOmissao).reduce((n, l) => n + (l.match(new RegExp(LEI_RE_OMISSAO.source, "g")) || []).length, 0);
  if (marcas >= 2) sinais.push("omitidos");
  if ((s.match(/\(\s*(?:NR|AC)\s*\)/g) || []).length >= 3) sinais.push("nr_ac");
  if (/passa(?:m|rá|rão)?\s+a\s+vigorar\s+com\s+as?\s+seguintes?\s+(?:altera[çc][õo]es|reda[çc][ãa]o)/i.test(s)) {
    sinais.push("passa_a_vigorar");
  }
  if (/^\s*Altera\s+(?:a|o|as|os|dispositivos)\b/im.test(s.slice(0, 3000))) sinais.push("altera");
  /* "[...]", "(NR)"/"(AC)" e "passa a vigorar…" bastam sozinhos: lei consolidada
   * não os tem. "Altera a…" no título, sozinho, é menos: só conta com outro sinal */
  const forte = sinais.some((x) => x === "omitidos" || x === "nr_ac" || x === "passa_a_vigorar");
  return { sim: forte || sinais.length >= 2, sinais };
}

/* =====================================================================
 * AS CITAÇÕES: artigos de OUTRA lei, entre aspas, dentro de um artigo desta
 *
 * O Planalto traz, nas leis que alteram outras, o artigo que ALTERA e, logo abaixo, o texto novo do artigo
 * ALTERADO entre aspas:
 *
 *   Art. 496. A Lei nº 5.172, de 25 de outubro de 1966 - Código Tributário Nacional, passa a vigorar com as
 *   seguintes alterações:
 *   “Art. 9º ..................................        <- o artigo 9º do CTN, sem mudar o caput
 *   IV - cobrar impostos ... sobre:
 *   ...................................... ” (NR)       <- fecha; (NR) = nova redação, (AC) = acréscimo
 *
 * A LC 214/2025 tem 49 desses artigos e 88 citados. Tratados como texto da própria lei, eles viravam artigos
 * falsos (o 9º depois do 496º), cabeçalho repetido (o fechamento repetido 58 vezes), aspa "corrigida" e linha
 * "colada" na frase de cima. Aqui se acha CADA REGIÃO citada (da linha que abre com aspas até a que fecha) e o
 * artigo que altera e a lei-alvo dele. Só regiões FECHADAS contam: uma aspa que nunca fecha não engole o texto.
 * ===================================================================== */
/* (19.106.0) o trecho citado pode abrir também com uma DIVISÃO: o Art. 178 da Lei 14.133 "passa a vigorar acrescido do
 * seguinte Capítulo II-B" no Código Penal e a citação abre com “CAPÍTULO II-B. Sem reconhecê-la, os Arts. 337-E a 337-P
 * viravam artigos da própria lei (a numeração "voltava" do 337-P para o 179) e as penas iguais deles, cabeçalho de página.
 * Só com a ASPA na frente: "CAPÍTULO II" sem aspas é divisão da própria lei. */
/* (19.238.1) a LC 227/2026: “PARTE QUINTA / TÍTULO ÚNICO / CAPÍTULO ÚNICO (a Lei 1.079 ganha uma Parte inteira) e “ANEXO
 * VII / “ANEXO XX (os anexos da LC 214 em nova redação). O número por extenso e o ANEXO não abriam a citação: os Arts.
 * 79-A e 79-B da Lei 1.079 viravam artigos da LC 227, e duas tabelas citadas eram oferecidas como anexos dela. */
const LEI_RE_ABRE_CITACAO = /^\s*[“"«]\s*(?:Art(?:\.|igo)?\s*\d|(?:CAP[ÍI]TULO|T[ÍI]TULO|SUB-?T[ÍI]TULO|LIVRO|PARTE|SUBSE[ÇC][ÃA]O|SE[ÇC][ÃA]O|ANEXO)\s+(?:[IVXLCDM\d]+|[ÚU]NIC[OA]|PRIMEIR[OA]|SEGUND[OA]|TERCEIR[OA]|QUART[OA]|QUINT[OA]|SEXT[OA]|S[ÉE]TIM[OA]|OITAV[OA]|NON[OA]|D[ÉE]CIM[OA])(?![A-Za-zÀ-ú]))/i;
/* fecha com aspas, a marca (NR)/(AC)/(VETADO) e — no Planalto — notas editoriais depois dela: "” (NR)   (Vide Lei nº 227)" */
const LEI_RE_NOTA_DEPOIS = "(?:\\s*\\((?:Vide|Vig[êe]ncia|Regulamento|Produ[çc][ãa]o|Reda[çc][ãa]o|Inclu[ií]d|Revogad)[^)]*\\))*";
const LEI_RE_FECHA_CITACAO = new RegExp("[”\"»]\\s*(?:\\((?:NR|AC|VETADO)\\))?" + LEI_RE_NOTA_DEPOIS + "\\s*\\.?\\s*$");
const LEI_RE_INTRO_ALTERACAO = /^\s*Art(?:\.|igo)?\s*\d+[ºo°]?(?:-[A-Z]+)?\.?\s+(?:Os|As|O|A)\s+(.+?),?\s+passa(?:m|rá|rão)?\s+a\s+vigorar/i;
const LEI_RE_VIGENCIA_PROPRIA = /^\s*Art(?:\.|igo)?\s*\d+[ºo°]?(?:-[A-Z]+)?\.?\s+Esta\s+(?:Lei|Emenda|Medida)/i;

function leiContaAspas(s) {
  const c = (re) => (String(s).match(re) || []).length;
  return { o: c(/[“«]/g), c: c(/[”»]/g), r: c(/"/g) };
}

/* a linha FECHA uma citação? termina com aspas, e sobra uma aspa de fechar (não é "a" de uma alínea) */
function leiLinhaFechaCitacao(s) {
  if (!LEI_RE_FECHA_CITACAO.test(s)) return false;
  const q = leiContaAspas(s);
  return q.c > q.o || (q.c === q.o && q.r % 2 === 1);
}

/* a linha ABRE e FECHA a citação sozinha: “Art. 5º Texto.” (NR) */
function leiLinhaCitacaoInteira(s) {
  if (!LEI_RE_FECHA_CITACAO.test(s)) return false;
  const q = leiContaAspas(s);
  return (q.o > 0 && q.o === q.c) || (q.r >= 2 && q.r % 2 === 0);
}

function leiMarcaDoFecho(s) {
  const m = String(s).match(new RegExp("\\((NR|AC|VETADO)\\)" + LEI_RE_NOTA_DEPOIS + "\\s*\\.?\\s*$"));
  return m ? m[1] : "";
}

/* as regiões citadas FECHADAS: [{ ini, fim, marca }] com índices de linha 0-based */
function leiRegioesCitadas(linhas) {
  const regioes = [];
  let ini = -1;
  for (let i = 0; i < linhas.length; i++) {
    const s = linhas[i];
    if (ini < 0) {
      /* (19.238.1) A ASPA DE ABRIR QUE FALTOU. No Planalto, o “Art. 493-A” da LC 214 citado no art. 174 da LC 227 veio
       * sem a aspa de abrir — só com a de fechar ("…qualquer das partes.”"). Fecho órfão logo depois de uma citação, com
       * um "Art." sem aspa colado nela e nenhum outro "Art." até o fecho: é o mesmo bloco de alteração, a citação
       * começa no "Art.". Sem isto, o 493-A virava um artigo da própria lei (entre o 174 e o 175). */
      if (regioes.length && leiLinhaFechaCitacao(s) && !LEI_RE_ABRE_CITACAO.test(s)) {
        const ant = regioes[regioes.length - 1];
        let k = ant.fim + 1;
        while (k < i && !String(linhas[k] || "").trim()) k++;
        const ehArt = (x) => /^\s*Art(?:\.|igo)?\s*\d/i.test(String(x || ""));
        let outro = false;
        for (let j = k + 1; j < i && !outro; j++) outro = ehArt(linhas[j]) || LEI_RE_INTRO_ALTERACAO.test(linhas[j]) || LEI_RE_VIGENCIA_PROPRIA.test(linhas[j]);
        if (k <= i && ehArt(linhas[k]) && !outro && !LEI_RE_INTRO_ALTERACAO.test(linhas[k]) && !LEI_RE_VIGENCIA_PROPRIA.test(linhas[k])) {
          regioes.push({ ini: k, fim: i, marca: leiMarcaDoFecho(s), semAbre: true });
          continue;
        }
      }
      if (!LEI_RE_ABRE_CITACAO.test(s)) continue;
      if (leiLinhaCitacaoInteira(s)) regioes.push({ ini: i, fim: i, marca: leiMarcaDoFecho(s) });
      else ini = i;
      continue;
    }
    /* a citação que NUNCA fechou não engole o resto: uma nova alteração ou a vigência da própria lei a encerra */
    if (LEI_RE_INTRO_ALTERACAO.test(s) || LEI_RE_VIGENCIA_PROPRIA.test(s)) { ini = -1; continue; }
    if (leiLinhaFechaCitacao(s)) { regioes.push({ ini, fim: i, marca: leiMarcaDoFecho(s) }); ini = -1; }
  }
  return regioes;
}

/* "Lei nº 5.172, de 25 de outubro de 1966 - Código Tributário Nacional" => { curto, nome } */
function leiAlvoDaAlteracao(bruto) {
  const s = String(bruto || "").replace(/\s+/g, " ").replace(/\s*[:;]\s*$/, "").trim();
  const nome = (s.match(/\s[-–—]\s+([^,;]+?)\s*$/) || [])[1] || "";
  const m = s.match(/(Lei Complementar|Lei|Decreto-Lei|Decreto Legislativo|Decreto|Medida Provisória|Emenda Constitucional)\s+n[ºo°.]*\s*([\d.]+(?:-\d+)?)/i);
  /* (19.284.0) "o art. 617 do Regulamento do IBS, divulgado pela Resolução CGIBS nº 6, de 30 de abril de 2026" */
  const mi = s.match(/(Resolu[çc][ãa]o|Instru[çc][ãa]o\s+Normativa|Portaria)(?:\s+Conjunta)?(?:\s+([A-Z][A-Za-z]{1,12}(?:\/[A-Z]{2,})?))?\s+n[ºo°.]*\s*([\d.]+)/i);
  if (mi && (!m || mi.index < m.index)) {
    const ano = (s.slice(mi.index + mi[0].length).match(/(\d{4})/) || [])[1] || "";
    const esp = /^resolu/i.test(mi[1]) ? "Resolução" : /^instru/i.test(mi[1]) ? "Instrução Normativa" : "Portaria";
    return { bruto: s.slice(0, 140), nome, curto: esp + " nº " + mi[3] + (ano ? "/" + ano : ""), orgao: mi[2] || "" };
  }
  if (m) {
    const ano = (s.slice(m.index + m[0].length).match(/(\d{4})/) || [])[1] || "";
    return { bruto: s.slice(0, 140), nome, curto: m[1] + " nº " + m[2] + (ano ? "/" + ano : "") };
  }
  if (/Ato das Disposi[çc][õo]es Constitucionais Transit[óo]rias/i.test(s)) return { bruto: s.slice(0, 140), nome: "", curto: "ADCT" };
  if (/Constitui[çc][ãa]o Federal/i.test(s)) return { bruto: s.slice(0, 140), nome: "", curto: "Constituição Federal" };
  return { bruto: s.slice(0, 140), nome, curto: s.slice(0, 70) };
}

/* Os BLOCOS DE ALTERAÇÃO de um texto: cada artigo próprio que "passa a vigorar com as seguintes alterações"
 * e as regiões citadas dele. `rec` = { "citacao:<linha>": true } são os que a pessoa mandou tratar como texto
 * comum (não entram em `citadas`).
 *   blocos: [{ id, linha, rotulo, alvo, trechos:[{ ini, fim, marca, artigos:[{ linha, num, numCru, semMudanca }] }],
 *             fim, n, recusado }]      (linha, ini, fim: 1-based)
 *   citadas: Set das linhas (1-based) que estão dentro de uma citação */
function leiLerCitacoes(linhas, rec) {
  rec = rec || {};
  const regioes = leiRegioesCitadas(linhas);
  const dentro = {};
  regioes.forEach((r) => { for (let k = r.ini; k <= r.fim; k++) dentro[k] = true; });
  const eventos = [];
  regioes.forEach((r) => eventos.push({ i: r.ini, tipo: "regiao", r }));
  linhas.forEach((s, i) => {
    if (dentro[i]) return;
    let intro = LEI_RE_INTRO_ALTERACAO.test(s) ? s : "";
    /* (19.284.0) A INTRODUÇÃO PARTIDA EM LINHAS. No PDF da Resolução CGIBS 13/2026 o "Art. 1º O art. 617 do
     * Regulamento…, divulgado pela" fica numa linha e "Resolução CGIBS nº 6, …, passa a vigorar…:" na outra: o bloco
     * ficava sem a lei alterada e o art. 617 do Regulamento nunca sabia que tinha mudado. Junta até 5 linhas, até o
     * ":" que abre a citação, sem atravessar outro artigo nem a própria citação. */
    if (!intro && /^\s*Art(?:\.|igo)?\s*\d/.test(s) && !/:\s*$/.test(s)) {
      let junto = s;
      for (let j = i + 1, q = 0; j < linhas.length && q < 5; j++) {
        const x = String(linhas[j] == null ? "" : linhas[j]).trim();
        if (!x) continue;
        if (dentro[j] || leiCasarArtigo(x)) break;
        junto += " " + x; q++;
        if (/:\s*$/.test(x)) break;
      }
      if (junto !== s && LEI_RE_INTRO_ALTERACAO.test(junto)) intro = junto;
    }
    if (intro) eventos.push({ i, tipo: "intro", s: intro });
    else if (leiCasarArtigo(s) && !LEI_RE_ABRE_CITACAO.test(s)) eventos.push({ i, tipo: "corte" });
  });
  eventos.sort((a, b) => a.i - b.i);
  const blocos = [];
  let atual = null;
  const rotuloDe = (s) => (String(s).match(/^\s*(Art(?:\.|igo)?\s*\d+[ºo°]?(?:-[A-Z]+)?)/i) || ["", "Art."])[1].replace(/^Artigo/i, "Art.");
  eventos.forEach((ev) => {
    if (ev.tipo === "intro") {
      const g = ev.s.match(LEI_RE_INTRO_ALTERACAO);
      atual = { id: "citacao:" + (ev.i + 1), linha: ev.i + 1, rotulo: rotuloDe(ev.s), alvo: leiAlvoDaAlteracao(g[1]), trechos: [], fim: ev.i + 1, n: 0, recusado: !!rec["citacao:" + (ev.i + 1)] };
      blocos.push(atual);
    } else if (ev.tipo === "corte") {
      atual = null;
    } else {
      if (!atual) {
        atual = { id: "citacao:o" + (ev.r.ini + 1), linha: ev.r.ini + 1, rotulo: "", alvo: null, trechos: [], fim: ev.r.fim + 1, n: 0, recusado: false };
        atual.recusado = !!rec[atual.id];
        blocos.push(atual);
      }
      const artigos = [];
      for (let k = ev.r.ini; k <= ev.r.fim; k++) {
        const a = /^\s*[“"«]?\s*a/.test(String(linhas[k])) ? null
          : String(linhas[k]).match(/^\s*[“"«]?\s*Art(?:\.|igo)?\s*(\d+[ºo°]?(?:\s*-\s*[A-Z]+)?)\.?\s*(.*)$/i);
        if (a) artigos.push({ linha: k + 1, num: leiNumNormal(a[1]), numCru: leiNumCruLimpo(a[1]), semMudanca: /^\.{5,}\s*(?:[”"»]\s*(?:\((?:NR|AC)\))?)?\s*$/.test(a[2]) });
      }
      atual.trechos.push({ ini: ev.r.ini + 1, fim: ev.r.fim + 1, marca: ev.r.marca, artigos });
      atual.fim = ev.r.fim + 1;
      atual.n += artigos.length;
    }
  });
  const citadas = new Set();
  blocos.forEach((b) => { if (!b.recusado) b.trechos.forEach((t) => { for (let k = t.ini; k <= t.fim; k++) citadas.add(k); }); });
  return { blocos, citadas, regioes };
}

/* A PARCELA DO TEXTO (0 a 1) que está dentro de artigos CITADOS entre aspas (regiões fechadas). */
function leiParcelaCitada(texto) {
  const linhas = String(texto || "").split("\n");
  const regioes = leiRegioesCitadas(linhas);
  let citado = 0, total = 0;
  linhas.forEach((s) => { total += s.length + 1; });
  regioes.forEach((r) => { for (let k = r.ini; k <= r.fim; k++) citado += linhas[k].length + 1; });
  return total ? citado / total : 0;
}

/* A lei É, no essencial, uma alteração de outra? Dois sinais que vêm de quem estuda:
 *  1. é uma EMENDA CONSTITUCIONAL — pela própria espécie, ela existe para alterar a Constituição;
 *  2. é uma lei em que a MAIORIA dos artigos é de alteração de outra lei (a LC 95/2022 de Caruaru).
 * A EC 132/2023 é (60% do texto são artigos citados da CF): a numeração e os parágrafos repetidos dela não
 * fazem sentido. A LC 214/2025 NÃO é: só 8% do texto são 43 artigos que alteram outras leis, no meio de 544
 * artigos dela — e a numeração dela vale. Fora a emenda, só o texto que "parece alteradora" E onde qualquer
 * destes é grande: a parte citada entre aspas (30%), a fração de artigos que dizem "passa a vigorar…" (a
 * maioria: 50%) ou a densidade das marcas (NR)/(AC): 0,3 por artigo E 0,2 por KB, as duas juntas. As marcas
 * NÃO dependem das aspas — a limpeza da colagem (grafia) as tira, e uma emenda salva sem aspas continua sendo
 * emenda. Medido nos textos oficiais, sem as aspas: EC 132 = 0,48 por artigo e 0,38 por KB; LC 214 = 0,12 por
 * artigo e 0,09 por KB. */
function leiEhAlteradora(texto) {
  const ident = leiIdentificar(texto);
  if (ident && ident.especie === "Emenda Constitucional") return true;
  if (!leiPareceAlteradora(texto).sim) return false;
  if (leiParcelaCitada(texto) >= 0.3) return true;
  const arts = leiArtigos(texto);
  if (!arts.length) return false;
  const intros = arts.filter((a) => /passa(?:m|rá|rão)?\s+a\s+vigorar|ficam?\s+acrescid|ficam?\s+revogad/i.test(String(a.texto).slice(0, 300))).length;
  const marcas = (String(texto || "").match(/\(\s*(?:NR|AC)\s*\)/g) || []).length;
  const kb = String(texto || "").length / 1000;
  return intros / arts.length >= 0.5 || (marcas / arts.length >= 0.3 && marcas / kb >= 0.2);
}

function leiConfereIdentidade(l, texto) {
  const novo = leiIdentificar(texto);
  if (!novo || !l || !l.numero) return { conflito: false, novo };
  const num = (x) => String(x || "").replace(/[.\s]/g, "").replace(/^0+/, "");
  const esp = (x) => String(x || "").toLowerCase().replace(/\s+/g, " ").trim();
  const conflito = num(l.numero) !== num(novo.numero)
    || (l.ano && novo.ano && String(l.ano) !== String(novo.ano))
    || (l.especie && novo.especie && esp(l.especie) !== esp(novo.especie));
  return { conflito: !!conflito, novo };
}

function leiCoberturaDaAtualizacao(antigos, novos) {
  const nn = {};
  (novos || []).forEach((a) => { nn[a.num] = true; });
  const todos = {};
  (antigos || []).forEach((a) => { todos[a.num] = a; });
  const nums = Object.keys(todos);
  const ausentes = nums.filter((k) => !nn[k]);
  return { total: nums.length, presentes: nums.length - ausentes.length, ausentes,
    pct: nums.length ? (nums.length - ausentes.length) / nums.length : 1 };
}

/* Os alertas de UM item da comparação. Cada um: { k, sev } com k = o sufixo
 * da chave de texto (lei_upd_al_<k>) e args para o texto. */
function leiAlertasDaMudanca(item, ctx) {
  const c = ctx || {};
  const al = [];
  const semNota = (s) => leiNormalizaComparacao(String(s || "").replace(/\([^)]*\)/g, ""));
  const palavras = (s) => leiNormalizaComparacao(s).toLowerCase().split(/[^a-zà-ú0-9]+/i).filter(Boolean);
  if (item.tipo === "mudou") {
    if (semNota(item.antigo) === semNota(item.novo)) al.push({ k: "so_anotacao", sev: "info" });
    if (new RegExp(LEI_RE_OMISSAO.source).test(item.novo)) al.push({ k: "omitido", sev: "alerta" });
    const a = leiNormalizaComparacao(item.antigo).length, b = leiNormalizaComparacao(item.novo).length;
    if (a > 80 && b < a * 0.6) al.push({ k: "menor", sev: "alerta", pct: Math.round(b / a * 100) });
    const pa = palavras(item.antigo), pb = new Set(palavras(item.novo));
    if (pa.length >= 8) {
      const comuns = pa.filter((w) => pb.has(w)).length;
      const jac = comuns / (pa.length + pb.size - comuns);
      if (jac < 0.35) al.push({ k: "outro", sev: "alerta", pct: Math.round(jac * 100) });
    }
    const nums = (s) => (String(s).match(/\d+(?:[.,]\d+)*/g) || []);
    const na = nums(item.antigo).filter((x) => nums(item.novo).indexOf(x) < 0);
    const nb = nums(item.novo).filter((x) => nums(item.antigo).indexOf(x) < 0);
    if (na.length || nb.length) {
      al.push({ k: na.length && nb.length ? "numeros" : (nb.length ? "numeros_novos" : "numeros_removidos"),
        sev: "info", de: na.slice(0, 4).join(", "), para: nb.slice(0, 4).join(", ") });
    }
    if (/^\s*Art[^\n(]{0,20}\(\s*revogad/i.test(String(item.novo).replace(/\s+/g, " "))) {
      al.push({ k: "revogado_no_texto", sev: "info" });
    }
  }
  if (/_texto$/.test(item.tipo)) al.push({ k: "revogado_texto", sev: "info" });
  if (item.tipo === "novo" && c.fora && c.fora[item.num]) al.push({ k: "fora_sequencia", sev: "alerta" });
  if (item.tipo === "revogado") {
    al.push({ k: "ausente", sev: "aviso" });
    if (c.cobertura && c.cobertura.pct < 0.9) al.push({ k: "ausente_incompleto", sev: "alerta", pct: Math.round(c.cobertura.pct * 100) });
  }
  return al;
}

/* A comparação em si, sem tela. opc.ausentes: "revogar" (padrão: o que não
 * aparece no texto novo vira "possivelmente revogado") | "presentes" (só os
 * artigos que estão nos dois textos são comparados). opc.ignorar: números
 * que se repetem DE VERDADE na lei gravada (corpo e ADCT), que a comparação
 * por número não sabe alinhar. */
function leiCompararVersoes(textoAntigo, textoNovo, opc) {
  const o = opc || {};
  const modo = o.ausentes === "presentes" ? "presentes" : "revogar";
  const ign = {};
  (o.ignorar || []).forEach((n) => { ign[leiNumNormal(n)] = true; });
  const antigos = leiArtigos(textoAntigo);
  const novos = leiArtigos(textoNovo);
  const porNumAntigo = {}, porNumNovo = {};
  antigos.forEach((a) => { porNumAntigo[a.num] = a; });
  novos.forEach((a) => { porNumNovo[a.num] = a; });
  const cobertura = leiCoberturaDaAtualizacao(antigos, novos);
  const fora = leiForaDaSequencia(novos);
  const itens = [];
  const soFormatacao = [];
  const naoComparados = [];
  Object.keys(porNumNovo).forEach((num) => {
    if (ign[num]) { naoComparados.push(num); return; }
    const a = porNumAntigo[num], b = porNumNovo[num];
    if (!a) itens.push({ num, numCru: b.numCru, tipo: "novo", antigo: "", novo: b.texto, aceito: false, recusado: false });
    else if (a.texto.replace(/\s+/g, " ").trim() !== b.texto.replace(/\s+/g, " ").trim()) {
      if (leiNormalizaComparacao(a.texto) === leiNormalizaComparacao(b.texto)) soFormatacao.push(num);
      /* O TEXTO NOVO, SOZINHO, JÁ DIZ QUE O ARTIGO FOI REVOGADO/VETADO/SUPRIMIDO (leiRevogacaoDoArtigo, já
       * calculado em b.revogacao por leiArtigos). Comparar isso como "mudou de redação" gerava alarme falso
       * ("só 9% das palavras coincidem", "texto bem menor") para uma mudança que é exatamente o esperado — e
       * perdia a fonte PRECISA que o texto novo traz (pode ser diferente lei da que a pessoa digitou no topo). */
      else if (b.revogacao) itens.push({ num, numCru: b.numCru, tipo: b.revogacao.tipo + "_texto", antigo: a.texto, novo: b.texto,
        revogacao: b.revogacao, fonteItem: b.revogacao.fonte || "", aceito: false, recusado: false });
      else itens.push({ num, numCru: b.numCru, tipo: "mudou", antigo: a.texto, novo: b.texto, aceito: false, recusado: false });
    }
  });
  if (modo === "revogar") {
    Object.keys(porNumAntigo).forEach((num) => {
      if (ign[num]) { if (naoComparados.indexOf(num) < 0) naoComparados.push(num); return; }
      if (!porNumNovo[num]) {
        itens.push({ num, numCru: porNumAntigo[num].numCru, tipo: "revogado",
          antigo: porNumAntigo[num].texto, novo: "", aceito: false, recusado: false });
      }
    });
  }
  itens.sort((x, y) => leiNumOrdem(x.num) - leiNumOrdem(y.num));
  itens.forEach((it) => { it.alertas = leiAlertasDaMudanca(it, { fora, cobertura }); });
  /* SEM RISCO: nenhum alerta de severidade "alerta" (precisa de atenção) ou "aviso" (incerto — ex.: artigo
   * AUSENTE, que "ausência não é prova de revogação"). Só "info" (nota, número que mudou, revogado pela
   * própria lei) conta como seguro — o botão "aceitar os sem risco" só mexe nesses. */
  itens.forEach((it) => { it.seguro = !it.alertas.some((a) => a.sev === "alerta" || a.sev === "aviso"); });
  return { itens, soFormatacao, naoComparados, cobertura };
}

/* =====================================================================
 * A LEI VIGENTE: TEXTO-BASE + ALTERAÇÕES POR CIMA
 *
 * `l.texto` (a "camada base") é o que foi colado, e nunca é reescrito por
 * uma emenda — fica intacto para sempre poder mostrar a redação
 * original. Toda alteração de artigo depois da criação da lei — edição
 * manual de um artigo ou a comparação de uma versão nova colada (ver
 * leiArtigoAlterar e o fluxo de dlgLeiAtualizar em lei-ui.js) — grava só
 * em `l.alteracoes`, um mapa {numArtigo: {texto, fonteAlteracao, data,
 * revogado?}}: a "camada de leitura e edição".
 *
 * Esta função funde as duas na hora de EXIBIR, sem tocar em nenhuma — é o
 * que se lê é sempre o texto vigente, e o que fica gravado nunca perde a
 * redação original.
 *
 * LIMITE CONHECIDO: a alteração é indexada só pelo NÚMERO do artigo, não
 * pela ocorrência. Na Constituição, corpo e ADCT repetem os mesmos
 * números — uma alteração no "art. 5º" cairia nos dois. Emenda não costuma
 * mexer no ADCT pelo número baixo do corpo, e resolver isso pediria uma
 * chave composta que este primeiro corte não vale a pena pagar.
 * ===================================================================== */
function leiArtigosEfetivos(l) {
  const base = leiArtigos(l && l.texto, leiOpcDaLei(l));
  const alt = (l && l.alteracoes) || {};
  const achados = {};

  const efetivos = base.map((a) => {
    const ov = alt[a.num];
    if (!ov) return a;
    achados[a.num] = true;
    if (ov.revogado) {
      return Object.assign({}, a, { revogado: true, fonteAlteracao: ov.fonteAlteracao || "", explicacao: ov.explicacao || "" });
    }
    const novoTxt = String(ov.texto || "");
    const lido = leiArtigos(novoTxt)[0];
    return Object.assign({}, a, {
      texto: novoTxt,
      corpo: lido ? lido.corpo : a.corpo,
      ementa: lido ? lido.ementa : a.ementa,
      alterado: true,
      fonteAlteracao: ov.fonteAlteracao || "",
      textoOriginal: a.texto,
      explicacao: ov.explicacao || "",
    });
  });

  /* artigos que só existem na camada de alteração (acrescentados por
   * emenda, ex. "150-A") entram ao lado do vizinho de número mais baixo,
   * pela mesma ordenação que leiNumOrdem já usa para o resto da lei */
  const novos = Object.keys(alt)
    .filter((num) => !achados[num] && !alt[num].revogado && String(alt[num].texto || "").trim())
    .map((num) => {
      const lido = leiArtigos(alt[num].texto)[0];
      return {
        num, numCru: (lido && lido.numCru) || num,
        ordem: leiNumOrdem(num),
        indice: -1,
        linha: 0, linhaFim: 0,
        rotulo: "Art. " + ((lido && lido.numCru) || num),
        ementa: lido ? lido.ementa : "",
        texto: alt[num].texto,
        corpo: lido ? lido.corpo : alt[num].texto,
        divisao: "", divisaoTipo: "",
        alterado: true, novo: true,
        fonteAlteracao: alt[num].fonteAlteracao || "",
        explicacao: alt[num].explicacao || "",
      };
    })
    .sort((x, y) => x.ordem - y.ordem);

  if (!novos.length) return efetivos;

  /* NÃO SE REORDENA A LISTA INTEIRA por ordem — a Constituição repete
   * número entre corpo e ADCT, e dois artigos de MESMO "ordem" existem
   * de propósito em posições diferentes do documento; um sort global
   * reagruparia os dois "art. 1º" lado a lado, e o resto de lei-ui.js
   * (ids, "onde parei") depende dessa posição real para desambiguar. Só
   * os artigos NOVOS precisam achar seu lugar — inserção pontual, sem
   * tocar a ordem relativa do que já estava certo. */
  const resultado = efetivos.slice();
  novos.forEach((novo) => {
    let pos = resultado.length;
    for (let i = 0; i < resultado.length; i++) {
      if (resultado[i].ordem > novo.ordem) { pos = i; break; }
    }
    resultado.splice(pos, 0, novo);
  });
  return resultado;
}

/* Grava (ou apaga) UMA entrada da camada de alteração — nunca mexe na
 * base. `dados` é {texto, fonteAlteracao, revogado?}; `dados` nulo apaga
 * a entrada e devolve o artigo à redação original. */
function leiArtigoAlterar(idLei, num, dados) {
  const l = leiDe(idLei);
  if (!l) return false;
  const alvo = leiNumNormal(num);
  const alt = Object.assign({}, l.alteracoes || {});
  if (!dados) {
    delete alt[alvo];
  } else {
    alt[alvo] = {
      texto: dados.revogado ? "" : String(dados.texto || ""),
      fonteAlteracao: String(dados.fonteAlteracao || ""),
      data: leisHojeISO(),
      revogado: !!dados.revogado,
    };
  }
  const ok = leiGuardar({ id: idLei, alteracoes: alt });
  if (ok) {
    try {
      reg("LEI", dados ? (dados.revogado ? "artigo revogado" : "artigo alterado")
                        : "alteração de artigo desfeita",
          (l.nome || idLei) + " · art. " + num
          + (dados && dados.fonteAlteracao ? " · " + dados.fonteAlteracao : ""));
    } catch (e) {}
  }
  return !!ok;
}

/* BLOCOS DE LEITURA.
 * A Lei 4.320 tem 115 artigos. "Li a lei" é uma pergunta que não se
 * responde com sim ou não, e um botão único de "li" transforma três
 * sessões de estudo numa marca só — ou, pior, em nenhuma, porque nunca
 * se termina.
 *
 * O corte natural é o capítulo, porque é o corte que a própria lei fez.
 * Quando a lei não tem divisão nenhuma (decreto curto, artigo único),
 * cai-se em blocos de tamanho fixo — melhor um corte arbitrário que um
 * bloco de 115 artigos. */
const LEI_ART_POR_BLOCO = 15;

function leiBlocos(texto, opc) {
  const arts = leiArtigos(texto, opc);
  if (!arts.length) return [];

  const temDivisao = arts.some((a) => a.divisao);
  const blocos = [];

  if (temDivisao) {
    arts.forEach((a) => {
      const ult = blocos[blocos.length - 1];
      if (ult && ult.divisaoId === (a.divisaoId || "")) ult.artigos.push(a);
      else blocos.push({ nome: a.divisao || "(sem divisão)", divisaoId: a.divisaoId || "",
        caminho: a.caminho || [], tipo: a.divisaoTipo || "", artigos: [a] });
    });
    /* Capítulo com dois artigos ao lado de um com quarenta é uma lista
     * inútil para planejar. Blocos muito grandes são partidos; muito
     * pequenos ficam como estão (são realmente curtos, e dizer isso é
     * informação boa: "este capítulo tem 2 artigos" convida a ler). */
    const partidos = [];
    blocos.forEach((b) => {
      if (b.artigos.length <= LEI_ART_POR_BLOCO * 1.6) { partidos.push(b); return; }
      const partes = Math.ceil(b.artigos.length / LEI_ART_POR_BLOCO);
      const tam = Math.ceil(b.artigos.length / partes);
      for (let i = 0; i < partes; i++) {
        partidos.push({
          nome: b.nome + " (" + (i + 1) + "/" + partes + ")",
          divisaoId: b.divisaoId, caminho: b.caminho, parte: (i + 1) + "/" + partes,
          tipo: b.tipo,
          artigos: b.artigos.slice(i * tam, (i + 1) * tam),
        });
      }
    });
    blocos.length = 0;
    partidos.forEach((p) => blocos.push(p));
  } else {
    for (let i = 0; i < arts.length; i += LEI_ART_POR_BLOCO) {
      const pedaco = arts.slice(i, i + LEI_ART_POR_BLOCO);
      blocos.push({
        nome: "Arts. " + pedaco[0].numCru + " a "
              + pedaco[pedaco.length - 1].numCru,
        chave: "arts:" + pedaco[0].numCru + "-" + pedaco[pedaco.length - 1].numCru,
        caminho: [],
        tipo: "",
        artigos: pedaco,
      });
    }
  }

  return blocos.map((b, i) => ({
    id: "b" + i,
    nome: b.nome,
    /* a CHAVE é o que se grava em l.blocos: estável e única (ver leiMigrarBlocos) */
    chave: b.chave || ("d:" + (b.divisaoId || "-") + (b.parte ? "|" + b.parte : "")),
    divisaoId: b.divisaoId || "",
    caminho: b.caminho || [],
    tipo: b.tipo,
    indice: i,
    de: b.artigos[0].num,
    ate: b.artigos[b.artigos.length - 1].num,
    quantos: b.artigos.length,
    artigos: b.artigos,
    /* 150 palavras por minuto é leitura corrida; lei seca não se lê
     * corrida, então metade disso. O número serve para dizer "este
     * capítulo é meia hora", que é o que decide se cabe hoje. */
    minutos: Math.max(3, Math.round(
      b.artigos.reduce((s, a) => s + (a.texto.match(/\S+/g) || []).length, 0) / 75)),
  }));
}

/* CAPÍTULO LIDO: A CHAVE É O ID DO BLOCO, NÃO O NOME.
 *
 * Até a 16.42 `l.blocos` guardava a data pela NOME do capítulo. No CTN há vários "CAPÍTULO I —
 * Disposições Gerais": marcar um marcava todos. Agora a chave é `b.chave` (o id da divisão, com
 * "|1/2" nos blocos partidos). Esta função traduz o que já estava gravado: cada nome antigo vira a
 * chave de TODO bloco que tinha aquele nome — o que a pessoa via marcado continua marcado, e daí
 * em diante cada capítulo se marca sozinho. Nome que não existe mais no texto fica como está. */
function leiMigrarBlocos(l) {
  const antigo = (l && l.blocos) || {};
  const novo = Object.assign({}, antigo);
  let mudou = false;
  const casaram = {};
  leiBlocos((l && l.texto) || "", leiOpcDaLei(l)).forEach((b) => {
    if (b.nome === b.chave || antigo[b.nome] === undefined) return;
    casaram[b.nome] = true;
    if (novo[b.chave] === undefined) { novo[b.chave] = antigo[b.nome]; mudou = true; }
  });
  Object.keys(casaram).forEach((k) => { delete novo[k]; mudou = true; });
  return { blocos: novo, mudou };
}

function leisMigrarBlocosDe(id) {
  const l = leiDe(id);
  if (!l || !l.texto) return false;
  const m = leiMigrarBlocos(l);
  if (!m.mudou) return false;
  leiGuardar({ id, blocos: m.blocos });
  return true;
}

/* ---------------------------------------------------------------------
 * MEXER NUM ARTIGO SEM MEXER NA LEI
 *
 * Lei muda. Uma emenda troca a redação de um artigo, outra acrescenta um
 * artigo no meio. Até aqui, a única forma de acompanhar isso era abrir a
 * lei inteira num campo de texto e caçar a linha certa entre centenas —
 * com o risco, a cada vez, de apagar sem querer o artigo vizinho ou uma
 * marca colorida que estava três parágrafos acima.
 *
 * Estas duas funções trabalham por ENDEREÇO, não por rolagem: sabem
 * exatamente onde o artigo começa e termina, e devolvem o texto inteiro
 * com só aquele pedaço trocado. Tudo o mais — marcas, artigos vizinhos,
 * cabeçalhos de capítulo — fica byte por byte como estava.
 * ------------------------------------------------------------------ */

function leiSubstituirArtigo(texto, num, novo) {
  const alvo = leiNumNormal(num);
  const arts = leiArtigos(texto);
  const a = arts.filter((x) => x.num === alvo)[0];
  if (!a) return null;
  const linhas = String(texto || "").split("\n");
  const corpo = String(novo || "").replace(/\s+$/, "").split("\n");
  linhas.splice(a.linha - 1, a.linhaFim - a.linha + 1, ...corpo);
  return linhas.join("\n");
}

/* ACRESCENTAR NO LUGAR CERTO.
 * O art. 12-A entra depois do 12 e antes do 13 — colar no fim do arquivo
 * daria uma lei em que o artigo novo aparece depois do "entra em vigor",
 * e o modo recitar leria a lei fora de ordem. Aqui o lugar é calculado
 * pela numeração, e o artigo entra logo abaixo do antecessor. */
function leiInserirArtigo(texto, novo) {
  const cru = String(novo || "").replace(/\s+$/, "");
  const primeiro = leiArtigos(cru)[0];
  if (!primeiro) return null;             /* não começa com "Art. N" */
  const arts = leiArtigos(texto);
  if (arts.some((x) => x.num === primeiro.num)) return null;   /* já existe */

  const linhas = String(texto || "").split("\n");
  const anterior = arts.filter((x) => x.ordem < primeiro.ordem).pop();
  const corpo = cru.split("\n");
  if (!anterior) {
    /* antes de todos: entra acima do primeiro artigo, preservando o
     * preâmbulo e a ementa da lei que vêm antes dele */
    const pos = arts.length ? arts[0].linha - 1 : linhas.length;
    linhas.splice(pos, 0, ...corpo, "");
  } else {
    linhas.splice(anterior.linhaFim, 0, "", ...corpo);
  }
  return linhas.join("\n").replace(/\n{3,}/g, "\n\n");
}

/* CITAÇÃO DE ARTIGO DENTRO DE OUTRO TEXTO.
 * Serve para ligar questão ↔ artigo: a questão diz "nos termos do art.
 * 167, IV, da CF", e é isso que permite responder "o art. 167 apareceu
 * em três questões suas, você errou duas".
 *
 * Aqui a regra é diferente da de cabeçalho: a citação vem no meio da
 * frase, não no começo da linha, e costuma trazer inciso e parágrafo
 * junto. Guardamos o inciso, mas a contagem é por ARTIGO — a banca
 * troca o inciso e mantém o artigo o tempo todo. */
const LEI_RE_CITACAO =
  /* (v18.50.0) o ordinal "o" não pode ser começo de palavra: "art. 10 ou no art. 11" virava "art. 10o" + "u" */
  /\bart(?:\.|igos?|s\.)?\s*(\d{1,4}(?:\s*[ºo°ª](?![a-zà-ü]))?(?:\s*[-–]\s*[A-Z])?(?:[-–][A-Z](?![a-zà-ü]))?)/gi;

function leiCitacoes(texto) {
  const achados = [];
  const vistos = {};
  leiCitacoesNoTexto(texto).forEach((c) => {
    if (!vistos[c.num]) {
      vistos[c.num] = { num: c.num, ordem: leiNumOrdem(c.num), incisos: [], paragrafos: [], vezes: 0 };
      achados.push(vistos[c.num]);
    }
    const v = vistos[c.num];
    v.vezes++;
    c.incisos.forEach((x) => { if (v.incisos.indexOf(x) < 0) v.incisos.push(x); });
    c.paragrafos.forEach((x) => { if (v.paragrafos.indexOf(x) < 0) v.paragrafos.push(x); });
  });
  return achados;
}

/* =====================================================================
 * A CITAÇÃO QUE SABE DE QUAL LEI ESTÁ FALANDO
 *
 * O DEFEITO QUE ISTO CONSERTA. O botão "⚖ consultar a lei" abria a
 * PRIMEIRA lei ligada ao tópico. Num tópico servido por duas — despesa
 * pública é a 4.320 E a LRF — o comentário citava uma e o app abria a
 * outra, calado. Quem lia acreditava estar conferindo o artigo certo.
 *
 * leiCitacoes (acima) conta artigos para o ranking e não precisa saber
 * de que lei eles são: a banca troca o inciso e mantém o artigo. Aqui a
 * pergunta é outra — "para ONDE este link leva?" — e a lei passa a ser
 * a metade que importa.
 *
 * DEVOLVE POSIÇÕES, NÃO HTML. {ini, fim} são deslocamentos no texto
 * original, para quem desenha montar o comentário com textContent e
 * nunca passar texto de questão por innerHTML. Um comentário vem de
 * IA ou de colagem; é conteúdo de fora.
 * ===================================================================== */

function leiTxtChave(x) {
  return String(x || "").toLowerCase().normalize("NFD")
    .replace(new RegExp("[\\u0300-\\u036f]", "g"), "")
    .replace(/\s+/g, " ").trim();
}

function leiEspecieChave(e) {
  const s = leiTxtChave(e);
  if (/complementar/.test(s)) return "lc";
  if (/decreto[\s-]?lei/.test(s)) return "decreto-lei";
  if (/emenda/.test(s)) return "ec";
  if (/decreto/.test(s)) return "decreto";
  if (/constitui/.test(s)) return "constituicao";
  if (/\blei\b/.test(s)) return "lei";
  /* (19.228.0) as infralegais (leiIdentificar as reconhece) */
  if (/resolu[cç][aã]o/.test(s)) return "resolucao";
  if (/instru[cç][aã]o\s+normativa/.test(s)) return "in";
  if (/portaria/.test(s)) return "portaria";
  return "";
}

/* O ENDEREÇO INTERNO, engolido um pedaço de cada vez.
 *
 * Entre o artigo e o nome da lei quase sempre há inciso, parágrafo e
 * alínea: "art. 156-A, § 1º, IV, da CF/88". Sem atravessar isso, o
 * rótulo da lei nunca é alcançado e a citação vira um link para lugar
 * nenhum. É um laço, e não um regex único, porque regex com quantificador
 * aninhado sobre texto livre é como se escreve um travamento sem querer.
 *
 * A ALÍNEA NUA É O CASO PERIGOSO. Concurso escreve "art. 150, VI, a, da
 * CF" sem parêntese, e aceitar "vírgula + letra" engoliria o ", o" de
 * "art. 20, o prazo é de 30 dias" — o link passaria a cobrir palavra de
 * português. O que separa os dois é o que vem DEPOIS: alínea é seguida de
 * vírgula, ponto ou parêntese; artigo definido é seguido de outra
 * palavra. Daí a espiada à frente, e as duas asserções que a guardam. */
const LEI_SUB = [
  /^\s*,?\s*inc(?:isos?)?\.?\s*[IVXLC]{1,6}(?![\wº])/i,
  /^\s*,?\s*[IVXLC]{1,6}(?![\wº])/,          /* maiúsculo de propósito */
  /^\s*,?\s*§+\s*\d{1,3}\s*[ºo°]?(?:\s*-\s*[A-Z])?/,
  /^\s*,?\s*par[áa]grafo\s+[úu]nico/i,
  /* "PARÁGRAFO 4" POR EXTENSO — o símbolo § já tinha padrão próprio (duas
   * linhas acima); faltava a mesma coisa escrita por extenso, do jeito
   * que uma IA (ou uma pessoa) digita sem querer procurar o símbolo. Foi
   * exatamente isso que quebrou "art. 60, parágrafo 4, IV, da CF": o
   * laço parava em "60" sem conseguir atravessar "parágrafo 4", e "da
   * CF" nunca era alcançado — a citação virava "ambígua" apesar de a lei
   * estar escrita ali do lado. */
  /^\s*,?\s*par[áa]grafo\s+\d{1,3}\s*[ºo°]?(?:\s*-\s*[A-Z])?/i,
  /* (v18.47.0) "alínea b" por extenso, sem parênteses — "art. 5º, inciso XV, alínea b, da Constituição Federal"
   * parava em "inciso XV" e a lei nunca era alcançada */
  /^\s*,?\s*al[íi]nea\s+[a-z](?![\wº])/i,
  /^\s*,?\s*(?:al[íi]nea\s*)?[a-z]\)/i,
  /^\s*,?\s*["'“”][a-z]["'“”]/i,
  /^\s*,\s*[a-k](?=\s*[,;.)]|\s*$)/,         /* alínea sem parêntese */
  /^\s*,?\s*caput/i,
];

/* OS RÓTULOS DE LEI, do mais específico para o mais geral.
 * A ordem é a regra: "Lei Complementar 101" tem de ser testado antes de
 * "Lei", e a sigla solta por último — ela é a mais faminta das dez e só
 * vira link se casar com um apelido guardado. */
/* (v18.79.0) "LC N° 145/2024" (N maiúsculo + o sinal de grau) e "LC N.º 145" não eram lidos: a citação ficava sem lei — 56
 * linhas assim no material do CTM. O "nº" aceita N/n, ponto e espaço antes do sinal. */
/* (19.298.0) A CONSTITUIÇÃO DO ESTADO NÃO É A FEDERAL. Todo rótulo que começava por "Constituição" valia como a CF: o
 * tópico "Constituição do Estado de Pernambuco" ganhava a proposta de ligar a Constituição Federal, e "art. 30 da
 * Constituição Estadual" abria o art. 30 da CF. Aqui se reconhece a do estado ("do Estado de X", "Estadual", "de X",
 * "CE/PE"). "Estado Democrático de Direito" não é estado nenhum. (Os nomes por extenso: LEI_UFS só nasce mais abaixo.) */
const LEI_UF_NOMES = "(?:Acre|Alagoas|Amap[áa]|Amazonas|Bahia|Cear[áa]|Esp[íi]rito\\s+Santo|Goi[áa]s|Maranh[ãa]o|Mato\\s+Grosso(?:\\s+do\\s+Sul)?|Minas(?:\\s+Gerais)?"
  + "|Par[áa]|Para[íi]ba|Paran[áa]|Pernambuco|Piau[íi]|Rio\\s+de\\s+Janeiro|Rio\\s+Grande\\s+do\\s+(?:Norte|Sul)|Rond[ôo]nia|Roraima|Santa\\s+Catarina|S[ãa]o\\s+Paulo|Sergipe|Tocantins)(?![\\wÀ-ÿ])";
const LEI_UF_SIGLAS = "(?:AC|AL|AP|AM|BA|CE|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)(?![\\wÀ-ÿ])";
const LEI_CONST_LOCAL = "constitui[çc][ãa]o\\s+(?:"
  + "(?:do\\s+estado(?!\\s+(?:democr|de\\s+direito|brasileiro|nacional|federal|moderno|liberal|social))|estadual)(?![\\wÀ-ÿ])"
  + "(?:\\s+d[eoa]\\s+(?:" + LEI_UF_NOMES + "|" + LEI_UF_SIGLAS + ")|\\s*[\\/(]\\s*" + LEI_UF_SIGLAS + "\\)?)?"
  + "|d[eoa]\\s+" + LEI_UF_NOMES + ")";
const LEI_RE_CONST_LOCAL = new RegExp("^" + LEI_CONST_LOCAL, "i");
const LEI_RE_CE_UF = new RegExp("^CE\\s*\\/\\s*" + LEI_UF_SIGLAS);
/* o rótulo é a constituição de um estado? { texto, uf } ("" quando não diz qual), senão null */
function leiConstLocal(rotulo) {
  const s = String(rotulo || "").replace(/\s+/g, " ").trim();
  const m = s.match(LEI_RE_CONST_LOCAL) || s.match(LEI_RE_CE_UF);
  if (!m) return null;
  const x = m[0];
  let uf = "";
  const sg = x.match(/(?:[\/(]\s*|\sd[eoa]\s+)([A-Za-z]{2})\)?$/);
  if (sg && LEI_UFS[sg[1].toUpperCase()]) uf = sg[1].toUpperCase();
  else {
    const n = leiTxtChave(x.replace(/^constitui\S+\s+(?:do\s+estado|estadual)?\s*(?:d[eoa]\s+)?/i, ""));
    if (n === "minas") uf = "MG"; else if (n) uf = leiUfDe(n);
  }
  return { texto: x, uf };
}
/* esta lei da biblioteca é a constituição de um estado? Pelo nome, por como a pessoa a chama, pela esfera e, sem nome que
 * diga, pela linha de título do texto. A Federal nunca é. */
function leiConstLocalDaLei(l) {
  if (!l) return null;
  const nome = String(l.nome || ""), k = leiTxtChave(nome);
  const com = (d) => ({ texto: d.texto, uf: d.uf || leiUfDe(l.uf) });
  let d = leiConstLocal(nome);
  if (d) return com(d);
  if (l.numero || /federa|republica|brasil|^(?:cf|crfb|adct)\b|^(?:emenda|lei|decreto|codigo)\b/.test(k)) return null;
  let ch = [];
  try { ch = leiChamadasDe(l); } catch (e) { ch = []; }
  for (const x of ch) if ((d = leiConstLocal(x))) return com(d);
  if (l.esfera === "estadual" && /^constitui/.test(k)) return { texto: nome, uf: leiUfDe(l.uf) };
  for (const x of String(l.texto || "").slice(0, 600).split("\n")) if (x.trim().length <= 90 && (d = leiConstLocal(x))) return com(d);
  return null;
}
/* as leis da biblioteca que são ESSA constituição estadual; o estado só decide quando os dois lados o dizem */
function leisConstLocais(loc, lista) {
  const ls = (lista || leisLista()).map((l) => ({ l, d: leiConstLocalDaLei(l) })).filter((x) => x.d && (!loc.uf || !x.d.uf || x.d.uf === loc.uf));
  const exatas = loc.uf ? ls.filter((x) => x.d.uf === loc.uf) : [];
  return (exatas.length ? exatas : ls).map((x) => x.l);
}
const LEI_ROTULOS = [
  new RegExp("^" + LEI_CONST_LOCAL, "i"),
  new RegExp("^CE\\s*\\/\\s*" + LEI_UF_SIGLAS),
  /^constitui[çc][ãa]o(?:\s+federal)?(?:\s+de\s+\d{4})?/i,
  /^(?:CF|CRFB)\s*\/?\s*(?:88|1988)?(?![\wº])/,
  /^lei\s+complementar\s*[nN]?\.?\s*[ºo°]?\.?\s*\d[\d.]{0,8}(?:\s*\/\s*\d{2,4})?/i,
  /^LC\s*[nN]?\.?\s*[ºo°]?\.?\s*\d[\d.]{0,8}(?:\s*\/\s*\d{2,4})?/,
  /^decreto[\s-]?lei\s*[nN]?\.?\s*[ºo°]?\.?\s*\d[\d.]{0,8}(?:\s*\/\s*\d{2,4})?/i,
  /^emenda\s+constitucional\s*[nN]?\.?\s*[ºo°]?\.?\s*\d{1,4}(?:\s*\/\s*\d{2,4})?/i,
  /^EC\s*[nN]?\.?\s*[ºo°]?\.?\s*\d{1,4}(?:\s*\/\s*\d{2,4})?/,
  /^lei\s*[nN]?\.?\s*[ºo°]?\.?\s*\d[\d.]{0,8}(?:\s*\/\s*\d{2,4})?/i,
  /^decreto\s*[nN]?\.?\s*[ºo°]?\.?\s*\d[\d.]{0,8}(?:\s*\/\s*\d{2,4})?/i,
  /* (19.289.0) "Resolução CGIBS nº 6/2026", "Resolução CGIBS nº 6, de 30 de abril de 2026", "Instrução Normativa RFB
   * nº 2.121", "Portaria Conjunta …" — antes o "art. 112 da Resolução CGIBS nº 6" ficava sem lei */
  /^(?:resolu[çc][ãa]o|instru[çc][ãa]o\s+normativa|portaria)(?:\s+conjunta)?(?:\s+[A-Z][A-Za-z]{1,12}(?:\/[A-Z]{2,})?)?\s*[nN][ºo°.]*\s*\d[\d.]{0,8}(?:\s*\/\s*\d{2,4}|,\s+de\s+\d{1,2}[ºo°]?\s+de\s+[a-zç]+\s+de\s+\d{4})?/i,
  /* (19.289.0) O REGULAMENTO PELO NOME: "Regulamento do Imposto sobre Bens e Serviços (IBS)", "Regulamento do IBS",
   * "Regulamento do ICMS de Alagoas" — palavras com maiúscula (e os conectivos entre elas), terminando numa delas ou
   * na sigla entre parênteses. "deste Regulamento" não é rótulo (não começa por "Regulamento d…") */
  /^[Rr]egulamento\s+d[oa]s?\s+[A-ZÀ-Ú][A-Za-zÀ-ú]*(?:(?:\s+(?:d[aeo]s?|e|sobre|a|o|em|para))*\s+(?:[A-ZÀ-Ú][A-Za-zÀ-ú]*|\([A-Z]{2,10}\)))*/,
  /^[A-Z]{3,6}(?![\wº])/,                    /* CTN, CLT, CDC, CPC */
];

/* A LEI ÀS VEZES VEM ANTES: "LC 101/2000, art. 1º".
 * Só conta se o rótulo TERMINAR onde o artigo começa — senão "Segundo a
 * doutrina, o art. 5º" acharia lei em "doutrina". */
function leiRotuloAntes(cauda) {
  const t = String(cauda || "").replace(/[\s,;:.—–-]+$/, "");
  if (!t) return "";
  for (let i = 0; i < LEI_ROTULOS.length; i++) {
    const base = LEI_ROTULOS[i];
    const g = new RegExp(base.source.replace(/^\^/, ""),
      base.flags.indexOf("i") >= 0 ? "gi" : "g");
    let m, achado = "";
    while ((m = g.exec(t)) !== null) {
      if (m.index + m[0].length === t.length) achado = m[0];
      if (m.index === g.lastIndex) g.lastIndex++;   /* casamento vazio */
    }
    if (achado) return achado;
  }
  return "";
}

/* O ENDEREÇO DENTRO DO ARTIGO, lido do trecho que a citação engoliu:
 * ", IV" → inciso IV; "§ 2º" → parágrafo 2º; ", b)" → alínea b. */
function leiLerSubEndereco(pedaco, sub) {
  const p = String(pedaco);
  let m;
  if ((m = p.match(/inc(?:isos?)?\.?\s*([IVXLC]{1,6})/i))) sub.incisos.push(m[1].toUpperCase());
  else if ((m = p.match(/^\s*(?:,|e|ou)?\s*([IVXLC]{1,6})(?![\wº])/))) sub.incisos.push(m[1]);
  else if ((m = p.match(/§+\s*(\d{1,3}[ºo°]?)(?:\s*-\s*([A-Z]))?/))) sub.paragrafos.push(m[1] + (m[2] ? "-" + m[2] : ""));
  else if (/par[áa]grafo\s+[úu]nico/i.test(p)) sub.paragrafos.push("único");
  else if ((m = p.match(/par[áa]grafo\s+(\d{1,3}[ºo°]?)(?:\s*-\s*([A-Z]))?/i))) sub.paragrafos.push(m[1] + (m[2] ? "-" + m[2] : ""));
  else if ((m = p.match(/al[íi]nea\s+([a-z])(?![\wº])/i))) sub.alineas.push(m[1].toLowerCase());
  else if ((m = p.match(/(?:al[íi]nea\s*)?([a-z])\)|["'“”]([a-z])["'“”]|^\s*,\s*([a-k])/i))) {
    sub.alineas.push((m[1] || m[2] || m[3]).toLowerCase());
  }
}

/* Engole o endereço interno de UM artigo: parágrafo, inciso, alínea. Devolve o
 * tamanho consumido e o que leu. "e V" só continua uma lista de incisos já
 * começada ("…, I, II, IV e V"). */
function leiConsumirEndereco(resto) {
  let r = resto, len = 0, ultimoFoiInciso = false;
  const sub = { incisos: [], paragrafos: [], alineas: [] };
  for (let k = 0; k < 12; k++) {          /* teto: endereço não é infinito */
    let achou = false;
    for (let i = 0; i < LEI_SUB.length; i++) {
      const t = r.match(LEI_SUB[i]);
      if (t && t[0].length) {
        leiLerSubEndereco(t[0], sub);
        ultimoFoiInciso = i <= 1;
        len += t[0].length; r = r.slice(t[0].length); achou = true;
        break;
      }
    }
    if (!achou && ultimoFoiInciso) {
      const t = r.match(/^\s*(?:e|ou)\s+([IVXLC]{1,6})(?![\wº])/);
      if (t) { sub.incisos.push(t[1]); len += t[0].length; r = r.slice(t[0].length); achou = true; }
    }
    if (!achou) break;
  }
  return { len, sub };
}

/* depois do número, estas palavras dizem que o número NÃO é outro artigo:
 * "arts. 5º e 6º, 10 dias" */
const LEI_RE_NAO_ARTIGO = /^\s*(?:dias?\b|m[êe]s(?:es)?\b|anos?\b|horas?\b|vezes\b|por\s+cento|%|UFMs?\b|reais\b|sal[áa]rios?\b|unidades\b|de\s+(?:janeiro|fevereiro|mar[çc]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro))/i;

/* =====================================================================
 * A CITAÇÃO É UMA LISTA — "arts. 77, 78 e 79 do CTN"
 *
 * O DEFEITO REAL. O comentário dizia "previstos nos arts. 77, 78 e 79 do
 * CTN" e só "arts. 77" virava link, sem lei: depois do primeiro número a
 * leitura parava, e o "do CTN" — que vale para os TRÊS artigos — nunca era
 * alcançado. Agora, depois de um artigo, o leitor segue a lista ("," ";" "e"
 * "ou" "a"), lê o endereço de cada um (inciso, parágrafo, alínea) e só então
 * procura a lei. Cada artigo da lista vira o seu próprio pedaço clicável,
 * todos com a mesma lei; o último engole o "do CTN". Se a lista não for
 * de artigos (plural) e não acabar numa lei, volta a ser só o primeiro:
 * "art. 5º, 10 dias" não vira duas citações.
 *
 * Cada item devolve incisos/paragrafos/alineas — o leitor usa para rolar até
 * o inciso citado ("art. 153, I, II, IV e V").
 * ===================================================================== */
/* (19.290.0) OS NOMES POPULARES COMO RÓTULO: as chamadas de mais de uma palavra das leis da biblioteca ("Lei de
 * Licitações", "Regulamento do ICMS de Alagoas (RICMS)" — com e sem a sigla) viram expressões sem diferença de acento e
 * de maiúscula. { depois: /^(…)/, antes: /(…)$/ } ou {} sem nenhuma. Refeitas só quando a lista de nomes muda. */
let leiPopCache = { chave: null, r: {}, ger: -1 };
/* sobe a cada gravação das leis (leisGravarTudo): sem gravação, a lista de nomes não mudou e nem é relida */
let leiPopGeracao = 0;
/* a lista em memória (IndexedDB): quando ela chega ou é trocada, os nomes são relidos */
function leiPopRef() { return typeof _leisCache !== "undefined" ? _leisCache : null; }
function leiRotulosPopulares() {
  if (leiPopCache.ger === leiPopGeracao && leiPopCache.ref === leiPopRef()) return leiPopCache.r;
  let tudo = {};
  try { tudo = typeof leisLerTudo === "function" ? leisLerTudo() : {}; } catch (e) { tudo = {}; }
  const nomes = [];
  Object.keys(tudo).forEach((id) => {
    const l = tudo[id];
    if (!l) return;
    let ch = [];
    try { ch = leiChamadasDe(l); } catch (e) { ch = []; }
    ch.forEach((c) => {
      const t0 = String(c || "").replace(/\s+/g, " ").trim();
      if (!/\s/.test(t0) || t0.length < 6) return;
      [t0, t0.replace(/\s*\([^)]*\)\s*$/, "")].forEach((x) => { if (/\s/.test(x) && nomes.indexOf(x) < 0) nomes.push(x); });
    });
  });
  const chave = nomes.join("|");
  if (leiPopCache.chave === chave) { leiPopCache.ger = leiPopGeracao; leiPopCache.ref = leiPopRef(); return leiPopCache.r; }
  let r = {};
  if (nomes.length) {
    const ac = { a: "aáàâã", e: "eéê", i: "ií", o: "oóôõ", u: "uúü", c: "cç" };
    const pad = (n) => Array.from(n).map((ch) => {
      if (/\s/.test(ch)) return "\\s+";
      const b = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      if (ac[b]) return "[" + ac[b] + ac[b].toUpperCase() + "]";
      return ch.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&");
    }).join("");
    const alt = nomes.slice().sort((x, y) => y.length - x.length).map(pad).join("|");
    try {
      r = { depois: new RegExp("^(?:" + alt + ")(?![A-Za-zÀ-ú0-9])", "i"),
            antes: new RegExp("(?:^|[^A-Za-zÀ-ú0-9])(?:" + alt + ")$", "i") };
    } catch (e) { r = {}; }
  }
  leiPopCache = { chave, r, ger: leiPopGeracao, ref: leiPopRef() };
  return r;
}

function leiCitacoesNoTexto(texto) {
  const s = String(texto || "");
  const out = [];
  const popular = leiRotulosPopulares();
  const re = new RegExp(LEI_RE_CITACAO.source, "gi");
  let m;
  while ((m = re.exec(s)) !== null) {
    const num = leiNumNormal(m[1]);
    if (!num || num === "0") {
      if (re.lastIndex === m.index) re.lastIndex++;
      continue;
    }
    const plural = /^(?:arts|artigos)/i.test(m[0].trim());
    const itens = [];
    let fim = m.index + m[0].length;
    const abrir = (ini, cru, n) => {
      const e = leiConsumirEndereco(s.slice(fim));
      fim += e.len;
      itens.push({ ini, fim, num: n, numCru: String(cru).replace(/\s+/g, ""), sub: e.sub });
    };
    abrir(m.index, m[1], num);

    /* a lista: ", 78", " e 79", "; e 154", " a 79" */
    for (let k = 0; k < 14; k++) {
      const c = s.slice(fim).match(/^(?:\s*[,;]\s*(?:(?:e|ou)\s+)?|\s+(?:e|ou|a|ao)\s+)(?:os?\s+)?(\d{1,4}(?:\s*[ºo°ª])?(?:\s*-\s*[A-Z])?(?:-[A-Z](?![a-zà-ü]))?)(?!\d)/);
      if (!c) break;
      if (LEI_RE_NAO_ARTIGO.test(s.slice(fim + c[0].length))) break;
      const n2 = leiNumNormal(c[1]);
      if (!n2 || n2 === "0") break;
      const iniNum = fim + c[0].length - c[1].length;
      fim += c[0].length;
      abrir(iniNum, c[1], n2);
    }

    /* (19.96.0) PARTES DO MESMO ARTIGO: "art. 105, § 2º e § 4º, da Lei nº 4.320/1964". A lista acima é de ARTIGOS
     * (números soltos); "e § 4º" é outra parte do art. 105, e parava a leitura antes da lei — o "art. 105, § 2º" ficava
     * sem lei e caía na lei do tópico (a LC 101, que nem tem art. 105). Cada parte vira o seu pedaço clicável, com o
     * número do artigo de antes; se a enumeração não acabar numa lei, volta a ser só o primeiro (a regra de baixo). */
    for (let k = 0; k < 8; k++) {
      const c = s.slice(fim).match(/^\s*(?:[,;]\s*)?(?:e|ou)\s+(?=(?:§|par[áa]grafo|inc(?:iso)?s?\.?\s|al[íi]nea))/i);
      if (!c) break;
      const ini2 = fim + c[0].length;
      const e = leiConsumirEndereco(s.slice(ini2));
      const sb = e.sub || {};
      if (!e.len || !((sb.paragrafos || []).length || (sb.incisos || []).length || (sb.alineas || []).length)) break;
      const base = itens[itens.length - 1];
      fim = ini2 + e.len;
      itens.push({ ini: ini2, fim, num: base.num, numCru: base.numCru, sub: sb, parte: true });
    }

    /* a lei, que vale para a lista toda */
    let resto = s.slice(fim);
    let rotulo = "";
    const p = resto.match(/^[\s,]*(?:(?:d[aoe]s?|de)\s+)?/i);
    const salto = p ? p[0].length : 0;
    const dep = resto.slice(salto);
    for (let j = 0; j < LEI_ROTULOS.length; j++) {
      const t2 = dep.match(LEI_ROTULOS[j]);
      if (t2) { rotulo = t2[0]; itens[itens.length - 1].fim = fim + salto + t2[0].length; fim += salto + t2[0].length; break; }
    }
    /* (19.290.0) O NOME POPULAR que a pessoa deu à lei ("Lei de Licitações", "Regulamento do ICMS de Alagoas") */
    if (!rotulo && popular.depois) {
      const t3 = dep.match(popular.depois);
      /* "Lei de Licitações Antigas": seguido de outra palavra com maiúscula, é a continuação de OUTRO nome */
      if (t3 && !/^\s+[A-ZÀ-Ú][a-zà-ú]/.test(dep.slice(t3[0].length))) { rotulo = t3[0]; itens[itens.length - 1].fim = fim + salto + t3[0].length; fim += salto + t3[0].length; }
    }
    /* lista que NÃO é de artigos e não acaba numa lei: era só o primeiro */
    if (itens.length > 1 && !plural && !rotulo) {
      itens.length = 1;
      fim = itens[0].fim;
    }
    if (!rotulo) rotulo = leiRotuloAntes(s.slice(Math.max(0, itens[0].ini - 48), itens[0].ini));
    if (!rotulo && popular.antes) {
      const t4 = s.slice(Math.max(0, itens[0].ini - 90), itens[0].ini).replace(/[\s,;:.—–-]+$/, "").match(popular.antes);
      if (t4) rotulo = t4[0].replace(/^[^A-Za-zÀ-ú0-9]+/, "");
    }
    itens.forEach((it, idx) => out.push({
      ini: it.ini, fim: it.fim, num: it.num, numCru: it.numCru,
      rotulo: rotulo || "", texto: s.slice(it.ini, it.fim),
      incisos: it.sub.incisos, paragrafos: it.sub.paragrafos, alineas: it.sub.alineas,
      lista: itens.length > 1, itemDaLista: idx,
    }));
    /* retomar DEPOIS do trecho inteiro: senão a lei que acabou de ser
     * consumida seria lida de novo como início de outra citação */
    re.lastIndex = fim > m.index ? fim : m.index + 1;
  }
  /* (19.248.0) A PARTE ANTES DO ARTIGO: "nos termos do § 3º do art. 44", "o inciso II do § 3º do art. 44", "alínea b do
   * inciso I do art. 5º". Só o "art. 44" virava link (abria o artigo inteiro) — na Resolução CGIBS 6 é a forma mais
   * comum, e a pessoa tentava ligar à mão. A parte de antes entra na citação, com o parágrafo, o inciso e a alínea. */
  const RE_PARTE_ANTES = /(?:(?:[Aa]l[íi]nea\s+["“]?[a-z]["”]?|[Ii]nciso\s+[IVXLCDM]+|§\s*\d{1,3}(?:\s*[ºo°])?|[Pp]ar[áa]grafo\s+[úu]nico)\s+d[oa]\s+)+$/;
  out.forEach((c, i) => {
    if (c.lista && c.itemDaLista) return;
    if ((c.paragrafos || []).length || (c.incisos || []).length || (c.alineas || []).length) return;
    const m2 = s.slice(Math.max(0, c.ini - 90), c.ini).match(RE_PARTE_ANTES);
    if (!m2) return;
    const ini2 = c.ini - m2[0].length;
    if (ini2 > 0 && /[A-Za-zÀ-ÿ0-9§]/.test(s[ini2 - 1])) return;
    if (out.some((o, j) => j !== i && o.fim > ini2 && o.ini < c.ini)) return;
    const pecas = m2[0].split(/\s+d[oa]\s+/).map((x) => x.trim()).filter(Boolean).reverse();
    let e = null;
    try { e = leiConsumirEndereco(", " + pecas.join(", ") + ", x"); } catch (er) { e = null; }
    const sb = (e && e.sub) || {};
    if (!((sb.paragrafos || []).length || (sb.incisos || []).length || (sb.alineas || []).length)) return;
    c.ini = ini2;
    c.texto = s.slice(ini2, c.fim);
    c.paragrafos = (sb.paragrafos || []).slice();
    c.incisos = (sb.incisos || []).slice();
    c.alineas = (sb.alineas || []).slice();
    c.parteAntes = true;
  });
  /* (v18.50.0) "art. 148 E art. 149 da Constituição": cada "art." abre uma citação nova, e só a ÚLTIMA alcançava a lei —
   * a primeira ficava "sem lei" (cinza) e caía no menu de escolha. Duas citações separadas só por "e", "ou", vírgula ou
   * ponto e vírgula são a mesma frase: a lei nomeada na de trás vale para a da frente (de trás para frente, para valer
   * numa fileira inteira: "art. 3º, art. 4º e art. 5º do CTN"). */
  for (let i = out.length - 2; i >= 0; i--) {
    const a = out[i], b = out[i + 1];
    if (a.rotulo || !b.rotulo) continue;
    /* (19.289.0) com vírgula, ";", "e" ou "ou" entre as duas — um " O " solto não liga nada: "Art. 1º O art. 617 do
     * Regulamento…" (o Art. 1º é o do próprio artigo, não do Regulamento) */
    if (/^\s*(?:[,;]\s*(?:(?:e|ou)\s+)?|(?:e|ou)\s+)(?:(?:n?[oa]s?)\s+)?$/i.test(s.slice(a.fim, b.ini))) {
      a.rotulo = b.rotulo;
      a.rotuloCompartilhado = true;
    }
  }
  return out;
}

/* Quais unidades de um artigo uma citação aponta: ", I, II" no caput,
 * "§ 4º-A", "§ 2º, II", "II, b)". Devolve as unidades da estrutura. */
function leiAcharUnidades(textoArtigo, sub) {
  const S = sub || {};
  /* (v19.5.0) SEM AS MARCAS DE ESTUDO: o inciso marcado no começo da linha ("==*II - excluir…") deixava de ser lido
   * como inciso, e a citação "art. 156, § 3º, II" não achava a parte citada. Tirar "==", "==*"… não muda o número
   * das linhas: quem chama continua cortando o texto original pelas mesmas linhas. */
  const est = leiEstruturaArtigo(String(textoArtigo == null ? "" : textoArtigo).replace(/==[!?§*~@]?/g, ""));
  const achadas = [];
  const semOrd = (x) => String(x).replace(/[ºo°]/g, "");
  const chavePar = (x) => {
    if (/^[úu]nico$/i.test(x)) return "PU";
    const m = semOrd(x).match(/^(\d+)(?:-([A-Z]))?$/);
    return m ? "P" + Number(m[1]) + (m[2] || "") : "";
  };
  const base = (S.paragrafos || []).length ? chavePar(S.paragrafos[0]) : "";
  const porChave = (k) => est.unidades.filter((u) => u.chave === k)[0];
  if ((S.incisos || []).length) {
    S.incisos.forEach((r) => {
      const k = (base ? base + ">" : "") + r.toUpperCase();
      const u = porChave(k);
      if (u) {
        achadas.push(u);
        if ((S.alineas || []).length === 1 && S.incisos.length === 1) {
          const a = porChave(k + ">" + S.alineas[0]);
          if (a) achadas.push(a);
        }
      }
    });
  } else if (base) {
    const u = porChave(base);
    if (u) achadas.push(u);
  }
  return achadas;
}

/* =====================================================================
 * O VÍNCULO PERMANENTE DE UM TRECHO DE COMENTÁRIO
 *
 * A leitura automática de "arts. 77, 78 e 79 do CTN" pode errar — sigla
 * desconhecida, frase fora do padrão, lei com nome parecido. Quem estuda
 * precisa poder dizer "este trecho é o CTN, artigos 77 a 79" UMA vez e ver
 * o link certo dali em diante, em qualquer questão que traga a mesma frase,
 * e poder desfazer ("este vínculo está errado"). O vínculo é guardado pelo
 * TEXTO do trecho (normalizado), não pela questão: a mesma frase repetida em
 * cem comentários é corrigida numa vez só, e melhorar a questão (o texto
 * mudar) não perde nada — só deixa de casar o trecho que mudou.
 *
 * Cada vínculo: { k: chave do trecho, trecho, leiId, artigos:[{num,numCru}] }.
 *
 * DESDE A v18.25.0: cada artigo pode levar a PARTE ({num, numCru: "113, § 1º",
 * base: "113", sub: {paragrafos, incisos, alineas}}), e o vínculo pode valer só
 * num tópico (chave = "disciplina›tópico"; a k passa a ser "chave|trecho").
 * Vínculo antigo, sem sub e sem chave, continua valendo em todo o app.
 * ===================================================================== */
const CIT_VINC_CHAVE = "eac_cit_vinculos";

/* (19.96.0) AS LEIS QUE OS VÍNCULOS JÁ USAM NUM TÓPICO, SEM ESTAREM LIGADAS A ELE. Antes da pergunta "ligar também ao
 * tópico?", o vínculo manual não ligava a lei: no backup de 07/11 eram 16 vínculos assim (a Lei 9.784 e a 4.717 em
 * "Atos administrativos", a 4.320 no PCASP…) — a lei não aparecia na lei seca do tópico nem na pasta 📋 do edital.
 * Devolve um par por lei e tópico: {leiId, chave, nome, topico, n (quantos vínculos)}. */
function citLigacoesSugeridas() {
  const pares = new Map();
  let vs = [];
  try { vs = citVinculosLer(); } catch (e) { vs = []; }
  vs.forEach((v) => {
    if (!v || v.nenhum || v.tipo === "jur" || !v.leiId || !v.chave) return;
    const l = leiDe(v.leiId);
    if (!l) return;
    const alvo = leisChaveComparavel(v.chave);
    if ((l.topicos || []).some((c) => leisChaveComparavel(c) === alvo)) return;
    const k = l.id + "|" + alvo;
    const p = pares.get(k) || { leiId: l.id, chave: v.chave, nome: l.apelido || l.nome, topico: String(v.chave).split("›").pop(), n: 0 };
    p.n++;
    pares.set(k, p);
  });
  return [...pares.values()];
}
function citLigarSugeridas(pares) {
  let n = 0;
  (pares || []).forEach((p) => { if (leiLigar(p.leiId, p.chave)) n++; });
  try { reg("LEI", "leis dos vínculos ligadas aos tópicos", n + " ligação(ões)"); } catch (e) {}
  return n;
}

function citVinculosLer() {
  try {
    const v = JSON.parse(localStorage.getItem(CIT_VINC_CHAVE) || "[]");
    return Array.isArray(v) ? v : [];
  } catch (e) { return []; }
}

function citVinculosGravar(lista) {
  try { localStorage.setItem(CIT_VINC_CHAVE, JSON.stringify(lista || [])); return true; }
  catch (e) { return false; }
}

function citChave(trecho) {
  return leiTxtChave(trecho).replace(/[^a-z0-9]+/g, " ").trim();
}

/* "77, 78 e 79" → [{num:"77",numCru:"77"}, …] — o que a pessoa digitou no campo de artigos */
function citLerArtigos(texto) {
  const out = [];
  (String(texto || "").match(/\d{1,4}\s*[ºo°ª]?(?:\s*-\s*[A-Z])?(?:-[A-Z])?/g) || []).forEach((x) => {
    const num = leiNumNormal(x);
    if (num && num !== "0" && !out.some((o) => o.num === num)) {
      out.push({ num, numCru: x.replace(/\s+/g, "") });
    }
  });
  return out;
}

/* DESDE A v18.34.0 o mesmo cadastro guarda também:
 *  · o vínculo DESLIGADO (nenhum: true) — "este link está errado, quero o
 *    trecho como texto"; ligar de novo o mesmo trecho troca um pelo outro;
 *  · o vínculo de JULGADO (tipo: "jur", jurId) — o trecho leva a um julgado
 *    guardado, escolhido à mão. A k ganha "jur:" para não colidir com a da lei. */
function citVinculoSalvar(v) {
  const kt = citChave(v && v.trecho);
  const tipo = v && v.tipo === "jur" ? "jur" : "lei";
  if (!kt || !(v.nenhum || (tipo === "jur" ? v.jurId : v.leiId))) return null;
  const chave = String((v && v.chave) || "");
  const k = (chave ? chave + "|" : "") + (tipo === "jur" ? "jur:" : "") + kt;
  const lista = citVinculosLer().filter((x) => x.k !== k);
  const r = { k, trecho: String(v.trecho).replace(/\s+/g, " ").trim(), leiId: v.nenhum || tipo === "jur" ? "" : v.leiId,
    artigos: v.nenhum || tipo === "jur" ? [] : (v.artigos || []).slice(0, 30), criado: new Date().toISOString() };
  if (tipo === "jur") { r.tipo = "jur"; r.jurId = v.nenhum ? "" : String(v.jurId); }
  if (v.nenhum) r.nenhum = true;
  if (chave) r.chave = chave;
  lista.push(r);
  return citVinculosGravar(lista) ? r : null;
}

function citVinculoRemover(k) {
  const lista = citVinculosLer();
  const nova = lista.filter((x) => x.k !== k);
  if (nova.length === lista.length) return false;
  return citVinculosGravar(nova);
}

/* Sobrepõe os vínculos permanentes às citações lidas do texto: cada trecho
 * guardado que aparece no texto vira UM pedaço clicável com a lei FIXA (leiId),
 * no lugar do que a leitura automática tinha achado ali. */
function citVinculosAplicar(texto, cits, chave) {
  const s = String(texto || "");
  let saida = (cits || []).slice();
  /* os de todo o app primeiro e os do tópico depois: no mesmo trecho, o do tópico vence */
  const ch = String(chave || "");
  const vs = citVinculosLer().filter((v) => v.tipo !== "jur" && (!v.chave || (ch && v.chave === ch)));
  vs.sort((a, b) => (a.chave ? 1 : 0) - (b.chave ? 1 : 0));
  vs.forEach((v) => {
    const molde = String(v.trecho || "").trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    if (!molde) return;
    let re;
    try { re = new RegExp(molde, "gi"); } catch (e) { return; }
    let m;
    while ((m = re.exec(s)) !== null) {
      const ini = m.index, fim = m.index + m[0].length;
      /* (19.72.0) O DESLIGADO NÃO APAGA UM VÍNCULO MAIOR FEITO À MÃO. Desligar "Lei nº 9.784/1999" num tópico e depois
       * ligar "art. 13 da Lei nº 9.784/1999" em todo o app: o desligado (do tópico, aplicado por último) cobria um pedaço
       * do vínculo novo e o tirava da tela — o vínculo ficava guardado e nunca virava link. O desligado continua tirando o
       * que a leitura automática achou e o vínculo igual ou menor; o vínculo à mão que CONTÉM o trecho desligado fica. */
      const contemDesligado = (c) => v.nenhum && c.permanente && c.ini <= ini && c.fim >= fim && (c.fim - c.ini) > (fim - ini);
      saida = saida.filter((c) => !(c.ini < fim && ini < c.fim) || contemDesligado(c));
      /* DESLIGADO: o trecho fica como texto (o que a leitura automática achou ali sai) */
      if (v.nenhum) { if (m[0].length === 0) re.lastIndex++; continue; }
      const a0 = (v.artigos || [])[0] || {};
      const sb = a0.sub || {};
      saida.push({ ini, fim, num: a0.num || "", numCru: a0.numCru || "", rotulo: "", texto: m[0],
        incisos: (sb.incisos || []).slice(), paragrafos: (sb.paragrafos || []).slice(), alineas: (sb.alineas || []).slice(),
        leiId: v.leiId, permanente: true, vinculoK: v.k, artigos: v.artigos || [], soTopico: !!v.chave });
      if (m[0].length === 0) re.lastIndex++;
    }
  });
  return saida.sort((x, y) => x.ini - y.ini);
}

/* (19.117.1) A CITAÇÃO DESENHADA ANTES DO VÍNCULO. Um link fica na tela com o que se sabia quando foi desenhado; se a
 * pessoa vinculou aquele mesmo trecho depois (noutro toque, noutra tela), o toque no link antigo tem de valer pelo
 * vínculo de agora — e não repetir a pergunta que acabou de ser respondida. Só troca quando o vínculo cobre a citação
 * inteira; o "desligado" não entra aqui (quem desligou não toca num link que sumiu). */
function citComVinculo(c, chave) {
  if (!c || c.permanente || c._jur || !c.texto) return c;
  let vs = [];
  try {
    const n = String(c.texto).length;
    vs = citVinculosAplicar(c.texto, [], chave).filter((x) => x.permanente && x.ini === 0 && x.fim === n);
  } catch (e) { vs = []; }
  if (!vs.length) return c;
  return Object.assign({}, c, vs[vs.length - 1], { ini: c.ini, fim: c.fim, texto: c.texto });
}

/* A LEI QUE A FRASE JÁ DISSE (v18.26.0).
 * "… sanção de ato ilícito (art. 3º do CTN), a multa é obrigação principal
 * (art. 113, § 1º)." — a segunda citação não repete a lei, mas quem lê sabe
 * que é o CTN: é a última lei nomeada NO MESMO PARÁGRAFO. Aqui isso vira
 * c.rotuloDeduzido; quem resolve (qsUiLeiAlvo) só usa quando o tópico não
 * decide sozinho (duas leis, ou nenhuma), e o link diz que a lei foi deduzida.
 * Parágrafo novo ("\n") esquece a lei. Devolve a última lei vista, para quem
 * percorre o texto em pedaços (a leitura do resumo, nó a nó). */
function leiDeduzirRotulos(texto, cits, antes) {
  const s = String(texto || "");
  let rot = String(antes || "");
  let pos = 0;
  (cits || []).forEach((c) => {
    if (s.slice(pos, c.ini).indexOf("\n") >= 0) rot = "";
    if (c.rotulo) rot = c.rotulo;
    /* "o art. 99 DESTA lei" aponta para a lei de quem escreve (a da questão),
     * não para a última citada: esse continua perguntando */
    else if (!c.leiId && rot && !/^\s*,?\s*(?:d|n)?(?:est[ae]s?|a\s+presente|o\s+presente)\b/i.test(s.slice(c.fim, c.fim + 30))) {
      c.rotuloDeduzido = rot;
    }
    pos = Math.max(pos, c.fim);
  });
  if (s.slice(pos).indexOf("\n") >= 0) rot = "";
  return rot;
}

/* os vínculos de JULGADO sobre as citações de julgado achadas no texto: o
 * ligado à mão vira link fixo para aquele julgado; o desligado tira o link */
function citVinculosAplicarJur(texto, jcs, chave) {
  const s = String(texto || "");
  let saida = (jcs || []).slice();
  const ch = String(chave || "");
  const vs = citVinculosLer().filter((v) => v.tipo === "jur" && (!v.chave || (ch && v.chave === ch)));
  vs.sort((a, b) => (a.chave ? 1 : 0) - (b.chave ? 1 : 0));
  vs.forEach((v) => {
    const molde = String(v.trecho || "").trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    if (!molde) return;
    let re;
    try { re = new RegExp(molde, "gi"); } catch (e) { return; }
    let m;
    while ((m = re.exec(s)) !== null) {
      const ini = m.index, fim = m.index + m[0].length;
      saida = saida.filter((c) => !(c.ini < fim && ini < c.fim));
      if (!v.nenhum) {
        saida.push({ ini, fim, texto: m[0], classe: "", numero: "", tribunal: "", jurId: v.jurId,
          permanente: true, vinculoK: v.k, soTopico: !!v.chave });
      }
      if (m[0].length === 0) re.lastIndex++;
    }
  });
  return saida.sort((x, y) => x.ini - y.ini);
}

/* =====================================================================
 * O VÍNCULO QUE ATRAVESSA UMA FORMATAÇÃO (v18.53.0)
 *
 * O relato: "mesmo após salvar e voltar, o link criado não fica visível
 * nem clicável caso não esteja com a marcação pontilhada embaixo" — só nos
 * links NOVOS, em trecho que antes não era link. A causa: o vínculo é
 * procurado nó de texto a nó de texto, e um trecho que passa por um
 * negrito, um itálico ou um grifo ("As **limitações ao poder de tributar**
 * constituem") fica partido em três nós — nenhum contém o trecho inteiro,
 * e o link nunca aparecia (enquanto o aviso dizia "o link agora tem 🔗").
 *
 * Aqui, ANTES da passada nó a nó: em cada bloco (parágrafo, item de lista),
 * os nós de texto são lidos juntos; o vínculo que casa ATRAVESSANDO nós
 * vira um link em cada pedaço (a formatação continua onde estava), com as
 * classes cit-parte/-ini/-fim (o 🔗 só no último) e o trecho inteiro em
 * _citTrecho (o destaque de "recém-ligado" acha os pedaços). O que cabe
 * num nó só fica para a passada de sempre.
 * criar(c) devolve o botão do link (null = não liga aquele tipo).
 * ===================================================================== */
const CIT_BLOCOS = /^(P|LI|H[1-6]|DIV|BLOCKQUOTE|TD|TH|DD|DT|SECTION|UL|OL|ARTICLE)$/;
function citLigarAtravessando(painel, chave, criar) {
  if (!painel || !painel.childNodes || typeof criar !== "function" || typeof document === "undefined") return 0;
  const vs = citVinculosLer().filter((v) => !v.nenhum && (!v.chave || (chave && v.chave === chave)));
  if (!vs.length) return 0;
  const grupos = new Map();
  const andar = (el, bloco) => {
    /* folha cujo texto não veio como nó (o simulador dos testes): vira nó, como em citLigarEm */
    if (el !== painel && !(el.childNodes || []).length && el.textContent && el.append) {
      const t0 = String(el.textContent);
      el.textContent = "";
      el.append(document.createTextNode(t0));
    }
    Array.from(el.childNodes || []).forEach((no) => {
      if (no.nodeType === 3) {
        if (!grupos.has(bloco)) grupos.set(bloco, []);
        grupos.get(bloco).push(no);
      } else if (no.nodeType === 1) {
        const tag = String(no.tagName || "").toUpperCase();
        if (tag === "BUTTON" || tag === "TEXTAREA" || tag === "INPUT" || tag === "A") return;
        andar(no, CIT_BLOCOS.test(tag) ? no : bloco);
      }
    });
  };
  andar(painel, painel);
  let n = 0;
  grupos.forEach((nos) => {
    if (nos.length < 2) return;
    const offs = [];
    let s = "";
    nos.forEach((no) => { offs.push(s.length); s += String(no.textContent || ""); });
    let cits = [];
    try { cits = citVinculosAplicar(s, [], chave).filter((c) => c.permanente); } catch (e) { cits = []; }
    try {
      cits = cits.concat(citVinculosAplicarJur(s, [], chave).filter((c) => c.permanente)
        .map((c) => Object.assign(c, { _jur: true, _frase: s.slice(Math.max(0, c.ini - 240), Math.min(s.length, c.fim + 240)).trim() })));
    } catch (e) {}
    const noDe = (p) => { let i = 0; while (i + 1 < offs.length && offs[i + 1] <= p) i++; return i; };
    const usados = [];
    cits.filter((c) => c.fim > c.ini && noDe(c.ini) !== noDe(c.fim - 1)).sort((a, b) => a.ini - b.ini).forEach((c) => {
      if (!usados.some((u) => u.ini < c.fim && c.ini < u.fim)) usados.push(c);
    });
    if (!usados.length) return;
    nos.forEach((no, i) => {
      const a = offs[i], txt = String(no.textContent || ""), b = a + txt.length;
      const cortes = usados.filter((c) => c.ini < b && a < c.fim);
      const pai = no.parentNode;
      if (!cortes.length || !pai || !pai.insertBefore) return;
      let pos = 0;
      cortes.forEach((c) => {
        const ini = Math.max(c.ini, a) - a, fim = Math.min(c.fim, b) - a;
        const lk = criar(c);
        if (!lk) return;
        if (ini > pos) pai.insertBefore(document.createTextNode(txt.slice(pos, ini)), no);
        lk.textContent = txt.slice(ini, fim);
        lk.className = (lk.className || "") + " cit-parte" + (c.ini >= a ? " cit-parte-ini" : "") + (c.fim <= b ? " cit-parte-fim" : "");
        lk._citTrecho = c.texto;
        pai.insertBefore(lk, no);
        pos = fim;
      });
      if (pos === 0) return;
      if (pos < txt.length) pai.insertBefore(document.createTextNode(txt.slice(pos)), no);
      pai.removeChild(no);
    });
    n += usados.length;
  });
  return n;
}

function leiRotuloChave(rotulo) {
  const s = leiTxtChave(rotulo);
  /* O ADCT NÃO É UMA LEI À PARTE — é o Ato das Disposições Constitucionais
   * Transitórias, publicado dentro do MESMO texto da Constituição de
   * 1988, com sua própria numeração de artigos (por isso "art. 130" pode
   * existir tanto no corpo quanto no ADCT — ver o comentário sobre isso
   * em leiNotaDe). "CF"/"CRFB" já eram reconhecidos assim; "ADCT" é o
   * mesmo caso, não um apelido configurável por lei — citar o ADCT sem
   * ter guardado um documento separado para ele é a regra, não a
   * exceção, e o caso real que motivou isto era exatamente esse: o
   * tópico já tinha a Constituição ligada, e o app oferecia "colar uma
   * lei nova" em vez de abrir a que já existia. */
  const loc = leiConstLocal(rotulo);
  if (loc) return { especie: "constituicao", numero: "", sigla: "", local: true, uf: loc.uf };
  if (/^(cf\b|cf\/|crfb|constitui|adct\b)/.test(s)) {
    return { especie: "constituicao", numero: "", sigla: "" };
  }
  /* (19.166.0) "Lcp nº 118" é como o Planalto escreve Lei Complementar nas notas de alteração; e "LC 015/2009" é a
   * mesma lei que "LC nº 15/2009" (o zero à esquerda não faz parte do número) */
  const especie = leiEspecieChave(
    /^lcp?\b/.test(s) ? "complementar" : /^ec\b/.test(s) ? "emenda" : s);
  const m = s.match(/(\d[\d.]*)/);
  const numero = m ? m[1].replace(/[.]/g, "").replace(/^0+(?=\d)/, "") : "";
  if (!especie && !numero) return { especie: "", numero: "", sigla: s.toUpperCase() };
  return { especie, numero, sigla: "" };
}

/* AS SIGLAS QUE O PRÓPRIO NOME DA LEI JÁ DIZ.
 *
 * O CASO REAL, com print: a Lei 5.172/1966 estava guardada como "Lei
 * 5.172/1966 - Código Tributário Nacional" e a citação "art. 77 do CTN"
 * caía em "CTN não está na sua biblioteca". A sigla só casava pelo campo
 * "apelido" — e nada no aplicativo preenche esse campo: quem cola a lei
 * nunca o vê. Na prática, toda sigla ficava desconhecida.
 *
 * A sigla de um código é as iniciais do título: Código Tributário
 * Nacional → CTN, Código de Processo Civil → CPC, Consolidação das Leis
 * do Trabalho → CLT. Vale para cada trecho do nome (antes/depois do
 * hífen) e com/sem a palavra "Lei" na frente — "Lei de Responsabilidade
 * Fiscal" é LRF, mas "Lei 5.172/1966 - Código Tributário Nacional" é
 * CTN, não LCTN. Duas leis com as mesmas iniciais dão dúvida (mais de
 * um candidato), e dúvida continua devolvendo null: não chuta. */
const LEI_PALAVRAS_LIGACAO = ["de", "da", "do", "das", "dos", "e", "a", "o", "as",
  "os", "em", "no", "na", "nos", "nas", "para", "por", "com", "sem", "ao", "aos"];
const LEI_PALAVRAS_ESPECIE = ["lei", "complementar", "decreto", "decreto-lei",
  "emenda", "constitucional", "medida", "provisoria", "resolucao", "portaria"];

/* (19.292.0) as siglas dependem só do nome: guardadas por nome. A pasta de um edital as pedia ~8.700 vezes por desenho
 * (cada citação × cada lei). Devolve sempre uma cópia (quem recebe pode mexer). */
const leiSiglasMemo = new Map();
function leiSiglasDoNome(nome) {
  const k = String(nome || "");
  let r = leiSiglasMemo.get(k);
  if (!r) {
    r = leiSiglasDoNomeCalc(k);
    if (leiSiglasMemo.size > 5000) leiSiglasMemo.clear();
    leiSiglasMemo.set(k, r);
  }
  return r.slice();
}
function leiSiglasDoNomeCalc(nome) {
  const out = [];
  const palavras = (txt) => leiTxtChave(txt).split(/[^a-z0-9]+/)
    .filter((w) => w && !/\d/.test(w) && LEI_PALAVRAS_LIGACAO.indexOf(w) < 0);
  const somar = (ws) => {
    const s = ws.map((w) => w[0]).join("").toUpperCase();
    if (s.length >= 2 && out.indexOf(s) < 0) out.push(s);
  };
  const semEspecie = (ws) => ws.filter((w) => LEI_PALAVRAS_ESPECIE.indexOf(w) < 0);
  const trechos = String(nome || "").split(/\s[-–—·|:]\s|[–—()]/);
  trechos.forEach((tr) => {
    const t2 = tr.trim();
    /* o trecho já é a própria sigla: "Lei 5.172/1966 (CTN)" */
    if (/^[A-ZÀ-Ú]{2,8}$/.test(t2) && out.indexOf(t2) < 0) out.push(t2);
    const ws = palavras(t2);
    somar(ws);
    somar(semEspecie(ws));
  });
  const todas = palavras(nome);
  somar(todas);
  somar(semEspecie(todas));
  return out;
}

/* VINCULAR À FORÇA: guarda a sigla que a pessoa escolheu como apelido
 * da lei. É o mesmo campo "apelido" que o casamento já lê, só que agora
 * alguém o preenche. Devolve true se acrescentou (false: nada novo, ou
 * o rótulo não parece uma sigla — "art. 5º da lei acima" não vira
 * apelido de ninguém). */
function leiApelidoAdicionar(idLei, rotulo) {
  const l = leiDe(idLei);
  if (!l) return false;
  /* SIGLA É UMA PALAVRA SÓ: com espaço no meio o rótulo é uma frase, e
   * o campo "apelido" separa por espaço — viraria várias siglas falsas */
  if (leiTxtChave(rotulo).indexOf(" ") >= 0) return false;
  const sg = leiApelidoChave(rotulo).toUpperCase();
  if (sg.length < 2 || sg.length > 16) return false;
  const tem = leiChamadasDe(l);
  if (tem.map((x) => leiApelidoChave(x).toUpperCase()).indexOf(sg) >= 0) return false;
  tem.push(sg);
  return !!leiGuardar({ id: l.id, chamadas: tem });
}

/* =====================================================================
 * (19.284.0) COMO AS CITAÇÕES CHAMAM A LEI: SIGLAS E NOMES POPULARES.
 *
 * O CASO REAL (14/12/2026): o campo "apelido" era UMA linha separada por espaço. Todo nome de mais de uma
 * palavra virava várias "siglas": "LEI DE LICITAÇÕES" = LEI, DE, LICITAÇÕES; "RESOLUÇÃO CGIBS 13 DE 2026" = cinco.
 * A janela reabria com elas separadas por vírgula e cada "guardar" gravava de novo a lista quebrada — a pessoa
 * consertava à mão toda vez.
 *
 * Agora a lista de verdade é `chamadas`: cada item INTEIRO ("CTN", "Lei de Licitações"). `apelido` continua
 * existindo, só com as SIGLAS (uma palavra cada), para o casamento das citações que já o lê. Espaço nunca separa:
 * só vírgula, ponto e vírgula ou quebra de linha.
 * ===================================================================== */
const LEI_CHAM_LIXO = LEI_PALAVRAS_LIGACAO.concat(LEI_PALAVRAS_ESPECIE, ["lc", "lcp", "ec", "mp", "in", "instrucao",
  "normativa", "ordinaria", "municipal", "estadual", "federal", "nacional", "n", "no", "nº", "numero", "art", "arts",
  "ac", "al", "ap", "am", "ba", "ce", "df", "es", "go", "ma", "mt", "ms", "mg", "pa", "pb", "pr", "pe", "pi", "rj",
  "rn", "rs", "ro", "rr", "sc", "sp", "se", "to"]);
/* "Resolução CGIBS 13/2026" → "CGIBS": o órgão que editou é identificação, não apelido */
function leiOrgaoDoNome(nome) {
  const m = String(nome || "").match(/^\s*(?:Resolu[çc][ãa]o|Instru[çc][ãa]o\s+Normativa|IN|Portaria|Delibera[çc][ãa]o|Ato\s+Declarat[óo]rio|Conv[êe]nio)\s+(?:Conjunta\s+)?([A-ZÀ-Ú][A-Za-zÀ-ú0-9/-]{1,15})\s+(?:n[ºo°.]*\s*)?\d/i);
  return m && !/^n[ºo°.]*$/i.test(m[1]) ? m[1] : "";
}
function leiChamEhSigla(x) { return !/\s/.test(String(x == null ? "" : x).trim()); }
/* limpa e ordena a lista: sem repetidos, sem número/ano solto, sem palavra de ligação ou de espécie como "sigla",
 * sem o número da própria lei (o app já acha a lei por ele). opc.migrando: também tira a cidade e o órgão (no
 * campo antigo eles iam junto: "CTM CARUARU", "CGIBS 6") */
function leiChamLimpar(lista, l, opc) {
  const o = opc || {};
  const out = [], vistos = new Set();
  const ente = leiTxtChave((l && l.ente) || "").replace(/^(?:estado|municipio|prefeitura|governo)\s+d[eoa]s?\s+/, "");
  const orgao = leiTxtChave(leiOrgaoDoNome(l && l.nome));
  const numLei = leiNumeroNorm(l && l.numero);
  (lista || []).forEach((x0) => {
    let x = String(x0 == null ? "" : x0).replace(/\s+/g, " ").trim().replace(/^[\s,;·]+|[\s,;·]+$/g, "");
    if (!x) return;
    const k = leiTxtChave(x);
    if (!/[a-z]/.test(k)) return;
    if (numLei) { const rc = leiRotuloChave(x); if (rc.numero && rc.numero === numLei) return; }
    if (leiChamEhSigla(x)) {
      const kk = leiApelidoChave(x);
      if (kk.length < 2 || kk.length > 16 || LEI_CHAM_LIXO.indexOf(kk) >= 0) return;
      if (o.migrando && ((ente && (kk === ente || kk === leiApelidoChave(ente))) || (orgao && kk === leiApelidoChave(orgao)))) return;
      x = x.toUpperCase();
    } else if (x.length > 80) return;
    if (vistos.has(k)) return;
    vistos.add(k);
    out.push(x);
  });
  return out;
}
/* o que a pessoa escreveu (no campo, ou no passo 2 de "Nova lei"): só vírgula, ponto e vírgula e linha separam */
function leiChamadasDoTexto(s) {
  return leiChamLimpar(String(s == null ? "" : s).split(/\s*[,;\n]+\s*/));
}
/* O CONSERTO DO CAMPO ANTIGO. Com vírgula, a pessoa já separava: cada pedaço é um item. Sem vírgula, o pedaço de
 * duas palavras ou mais que está no NOME da lei volta a ser um nome inteiro ("LEI DE LICITAÇÕES" em "Lei 14.133/2021
 * Lei de Licitações" → "Lei de Licitações", com a grafia do nome); o resto é palavra solta, que só fica se for sigla. */
function leiChamadasDoApelido(ap, l) {
  const s = String(ap == null ? "" : ap).trim();
  if (!s) return [];
  if (/[,;]/.test(s)) return leiChamLimpar(s.split(/\s*[,;]+\s*/), l, { migrando: true });
  /* a barra fica dentro da sigla: "CF/88", "RICMS/AL" */
  const toks = s.split(/\s+/).filter(Boolean);
  const nomeW = String((l && l.nome) || "").split(/\s+/).filter(Boolean);
  const chave = (w) => leiTxtChave(w).replace(/[^a-z0-9-]/g, "");
  const nomeK = nomeW.map(chave);
  const lig = (w) => LEI_PALAVRAS_LIGACAO.indexOf(w) >= 0;
  const out = [];
  let i = 0;
  while (i < toks.length) {
    let achou = null;
    for (let j = toks.length; j >= i + 2 && !achou; j--) {
      const run = toks.slice(i, j).map(chave);
      if (run.some((w) => !w || /\d/.test(w)) || lig(run[0]) || lig(run[run.length - 1])) continue;
      if (!run.some((w) => LEI_CHAM_LIXO.indexOf(w) < 0)) continue;
      for (let p = 0; p + run.length <= nomeK.length; p++) {
        /* o começo do nome que vem antes do número é a IDENTIFICAÇÃO ("Resolução CGIBS" 13/2026), não apelido */
        if (p === 0 && /\d/.test(nomeK[run.length] || "")) continue;
        if (run.every((w, q) => nomeK[p + q] === w)) {
          achou = { j, txt: nomeW.slice(p, p + run.length).join(" ").replace(/^[-–—(]+|[-–—),.;:]+$/g, "") };
          break;
        }
      }
    }
    if (achou) { out.push(achou.txt); i = achou.j; } else { out.push(toks[i]); i++; }
  }
  return leiChamLimpar(out, l, { migrando: true });
}
/* a lista de uma lei: a nova, ou a tirada do campo antigo (lei que ainda não passou pelo conserto) */
function leiChamadasDe(l) {
  if (!l) return [];
  if (Array.isArray(l.chamadas)) return l.chamadas.slice();
  return leiChamadasDoApelido(l.apelido, l);
}
/* o campo antigo, que o casamento das citações lê: só as siglas, uma palavra cada */
function leiApelidoDasChamadas(lista) {
  return (lista || []).filter(leiChamEhSigla).map((x) => String(x).toUpperCase()).join(" ");
}
/* O QUE O APP JÁ RECONHECE SOZINHO — para a pessoa não escrever de novo. Só entra a forma que, CONFERIDA no casamento
 * de verdade (leiCandidatosDoRotulo), acha esta lei e nenhuma outra. */
function leiChamadasAutomaticas(l, lista) {
  if (!l) return [];
  const ls = lista || (typeof leisLista === "function" ? leisLista() : []);
  const nome = String(l.nome || "");
  const esp = leiEspecieChave(l.especie || nome);
  /* "14133" → "14.133", como o nome escreve (lei e decreto; LC e EC vêm sem ponto: "LC 214") */
  const num0 = leiNumeroNorm(l.numero);
  const num = /^(lei|decreto|decreto-lei)$/.test(esp) && /^\d{4,}$/.test(num0) ? num0.replace(/\B(?=(\d{3})+$)/g, ".") : num0;
  const ano = String(l.ano || "");
  const orgao = leiOrgaoDoNome(nome);
  const ab = { lc: "LC", lei: "Lei", decreto: "Decreto", "decreto-lei": "Decreto-Lei", ec: "EC", portaria: "Portaria", in: "IN",
    resolucao: "Resolução" + (orgao ? " " + orgao : "") }[esp];
  const cands = [];
  if (esp === "constituicao") cands.push("CF/88", "CRFB", "Constituição Federal");
  if (ab && num) { if (ano) cands.push(ab + " " + num + "/" + ano); cands.push(ab + " " + num); }
  /* (19.289.0) a lei que REGULAMENTA algo (pela ementa) já é reconhecida como "Regulamento do …" */
  try {
    const rg = leiRegulamentoDaLei(l);
    if (rg.objeto) {
      /* "do Imposto…", "da Contribuição…" (a primeira palavra diz o gênero) */
      const pre = /^\S*(?:ção|são|dade|a)\b/i.test(rg.objeto) ? "da" : "do";
      if (rg.sigla) cands.push("Regulamento " + pre + " " + rg.sigla);
      cands.push("Regulamento " + pre + " " + rg.objeto);
    }
  } catch (e) {}
  /* as iniciais do título — só quando a lista não tem sigla nenhuma (com "CTN" guardada, "LCTN" é ruído); e "LLL"
   * (Lei de Licitações) casa, mas mostrar não ajuda ninguém */
  if (!leiChamadasDe(l).some(leiChamEhSigla)) try { leiSiglasDoNome(nome).filter((x) => x.length >= 3 && !/^(.)\1+$/.test(x)).forEach((x) => cands.push(x)); } catch (e) {}
  const ja = leiChamadasDe(l).map((x) => leiTxtChave(x));
  const out = [];
  cands.forEach((c) => {
    if (out.indexOf(c) >= 0 || ja.indexOf(leiTxtChave(c)) >= 0) return;
    let cs = [];
    try { cs = leiCandidatosDoRotulo(c, ls); } catch (e) { cs = []; }
    if (cs.length === 1 && cs[0].id === l.id) out.push(c);
  });
  return out.slice(0, 4);
}
/* O CONSERTO, uma vez, de todas as leis: grava `chamadas` e o `apelido` só com siglas; e a espécie que o nome diz e
 * ficou vazia (as Resoluções perdiam a espécie ao guardar a procedência). Devolve quantas leis mudaram. */
function leisMigrarChamadas() {
  let n = 0;
  const det = [];
  let gravar = false;
  try {
    const tudo = leisLerTudo();
    Object.keys(tudo).forEach((id) => {
      const l = tudo[id];
      if (!l) return;
      const campos = {};
      if (!Array.isArray(l.chamadas)) {
        const ch = leiChamadasDoApelido(l.apelido, l);
        campos.chamadas = ch;
        const ap = leiApelidoDasChamadas(ch);
        if (ap !== String(l.apelido || "")) { campos.apelido = ap; det.push((l.nome || id) + ": «" + (l.apelido || "") + "» → " + (ch.length ? ch.join(" · ") : "(nada)")); }
      }
      if (!l.especie && typeof leiCamposDoNome === "function") {
        const esp = leiCamposDoNome(l.nome || "").especie;
        /* só as que o defeito apagava (antes de 19.284.0, leiCamposDoNome não as conhecia) */
        if (/^(Resolução|Instrução Normativa|Portaria)$/.test(esp)) { campos.especie = esp; det.push((l.nome || id) + ": espécie " + esp); }
      }
      if (campos.apelido !== undefined || campos.especie) { tudo[id] = Object.assign({}, l, campos); gravar = true; n++; }
    });
    /* só grava quando algo MUDOU de verdade (a sigla ou a espécie): a lei sem `chamadas` e sem nada a consertar continua
     * como está (leiChamadasDe a lê do campo antigo). Gravar à toa redesenhava o leitor e, com a leitura do IndexedDB
     * falhando, copiava a sobra por cima */
    if (gravar && !leisGravarTudo(tudo)) return -1;
  } catch (e) { return -1; }
  if (n > 0) {
    try { if (typeof reg === "function") reg("LEI", "siglas e nomes das leis organizados (nome de várias palavras volta a ser um nome só)", n + " lei(s) · " + det.join(" | ").slice(0, 1500)); } catch (e) {}
    try { if (typeof toastMsg === "function" && typeof t === "function") toastMsg(t("lei_cham_migradas", { n }), 8000); } catch (e) {}
  }
  return n;
}

/* CASAR O RÓTULO COM A BIBLIOTECA.
 *
 * DEVOLVE null QUANDO HÁ DÚVIDA — zero candidatos ou mais de um. É a
 * decisão central deste arquivo: abrir a lei errada em silêncio é pior
 * que não abrir nada, porque a pessoa confere o artigo, vê que bate, e
 * guarda na cabeça uma regra que não é a que caiu na prova. Com null,
 * quem desenha abre a modal de vincular e a escolha volta para as mãos
 * de quem sabe. */
/* A CHAVE DO APELIDO: o rótulo sem espaço nem pontuação ("CF/88" ->
 * "cf88"), a mesma normalização de leiApelidoAdicionar — o que a pessoa
 * mandou lembrar tem de casar com o que a citação diz, senão o
 * marcador grava e a citação seguinte continua sem achar. */
function leiApelidoChave(x) {
  return leiTxtChave(x).replace(/[^a-z0-9-]/g, "");
}

/* QUAIS LEIS CASAM COM O RÓTULO — a lista inteira, para quem precisa
 * dizer POR QUE não abriu (zero, ou mais de uma). leiCasarRotulo, logo
 * abaixo, só devolve a lei quando sobra exatamente uma. */
/* (19.289.0) as chaves de uma frase, com e sem a sigla entre parênteses no fim */
function leiFraseVariantes(s) {
  const k = (x) => leiTxtChave(x).replace(/[^a-z0-9à-ú -]/g, " ").replace(/\s+/g, " ").trim();
  const t0 = String(s == null ? "" : s).trim();
  const out = [k(t0)];
  const m = t0.match(/^(.*\S)\s*\(([A-Za-z]{2,10})\)\s*$/);
  if (m) {
    out.push(k(m[1]));
    /* "Regulamento do Imposto sobre Bens e Serviços (IBS)" → "Regulamento do IBS" */
    const p = m[1].match(/^(.*?\s(?:d[aeo]s?|de))\s+[A-ZÀ-Ú]/);
    if (p) out.push(k(p[1] + " " + m[2]));
  }
  return out.filter((x, i) => x && out.indexOf(x) === i);
}
/* as chaves do OBJETO de um rótulo "Regulamento do X": [] quando não é regulamento */
function leiRegulamentoDoRotulo(rotulo) {
  const m = String(rotulo == null ? "" : rotulo).trim().match(/^regulamento\s+d[oa]s?\s+(.+)$/i);
  return m ? leiObjetoChaves(m[1]) : [];
}
/* "Imposto sobre Bens e Serviços (IBS)" → ["imposto sobre bens e servicos ibs", "imposto sobre bens e servicos", "ibs"] */
function leiObjetoChaves(obj) {
  const k = (x) => leiTxtChave(x).replace(/[^a-z0-9à-ú -]/g, " ").replace(/\s+/g, " ").trim();
  const t0 = String(obj || "").trim();
  const out = [k(t0)];
  const m = t0.match(/^(.*\S)\s*\(([A-Za-z]{2,10})\)\s*$/);
  if (m) out.push(k(m[1]), k(m[2]));
  return out.filter((x, i) => x && out.indexOf(x) === i);
}
/* O QUE A LEI REGULAMENTA, pela ementa (no começo do texto): "Regulamenta o Imposto sobre Bens e Serviços (IBS) e dá
 * outras providências" → { objeto: "Imposto sobre Bens e Serviços (IBS)", sigla: "IBS", chaves }. A ementa tem de
 * COMEÇAR a linha por "Regulamenta" ou "Aprova o Regulamento": "Altera o Regulamento…" é de quem altera. */
const leiRegCache = {};
function leiRegulamentoDaLei(l) {
  const vazio = { objeto: "", sigla: "", chaves: [] };
  if (!l || !l.texto) return vazio;
  const tx = String(l.texto);
  const ck = (l.id || "") + "|" + tx.length + "|" + tx.slice(0, 60);
  if (leiRegCache[ck]) return leiRegCache[ck];
  let r = vazio;
  const linhas = tx.slice(0, 2500).split(/\r?\n/);
  for (let i = 0; i < linhas.length; i++) {
    if (!/^\s*(?:Regulamenta\s|Aprova\s+o\s+Regulamento\s+d)/i.test(linhas[i])) continue;
    const junto = linhas.slice(i, i + 6).filter((x) => x.trim()).join(" ").replace(/\s+/g, " ").trim();
    const m = junto.match(/^(?:Regulamenta|Aprova\s+o\s+Regulamento\s+d[oa]s?)\s+(?:(?:o|a|os|as)\s+)?(.+?)(?:\s*,?\s+e\s+d[áa]\s+outras|[.;]|$)/i);
    /* o objeto é um NOME (com maiúscula: "Imposto sobre…", "ICMS"), nunca "os arts. 182 e 183 da Constituição" (o
     * Estatuto da Cidade "regulamenta" artigos — não é "o Regulamento" de nada) */
    if (m && m[1].length <= 140 && /^[A-ZÀ-Ú]/.test(m[1]) && !/^arts?\b/i.test(m[1])) {
      const objeto = m[1].trim();
      const sg = (objeto.match(/\(([A-Za-z]{2,10})\)\s*$/) || [])[1] || "";
      r = { objeto, sigla: sg, chaves: leiObjetoChaves(objeto) };
    }
    break;
  }
  leiRegCache[ck] = r;
  return r;
}

function leiCandidatosDoRotulo(rotulo, lista) {
  const alvo = leiRotuloChave(rotulo);
  const ls = lista || leisLista();
  let cand = [];

  /* O APELIDO EXPLÍCITO GANHA EM QUALQUER RAMO. É a escolha da pessoa
   * ("vincular à força"), e antes ela só valia no ramo das siglas: com
   * duas leis parecidas com a Constituição na biblioteca (a federal e a
   * estadual, ou a CF guardada duas vezes), o ramo da Constituição
   * ignorava o apelido, "CF/88" continuava em dúvida e o marcador
   * parecia não ter feito nada — o caso real do print. Só vale para o
   * rótulo de uma palavra (é o que o apelido guarda), e duas leis com o
   * mesmo apelido continuam sendo dúvida. */
  const chaveAp = leiApelidoChave(rotulo);
  if (chaveAp.length >= 2 && String(rotulo || "").trim().indexOf(" ") < 0) {
    const explicitas = ls.filter((l) => String(l.apelido || "").split(/[\s/,]+/)
      .filter(Boolean).some((x) => leiApelidoChave(x) === chaveAp));
    if (explicitas.length) return explicitas;
  }
  /* (19.284.0) O NOME POPULAR: "Lei de Licitações", "Código Tributário Municipal de Caruaru" — o item inteiro da lista
   * `chamadas`, nunca palavra por palavra */
  const kFrase = leiTxtChave(rotulo).replace(/[^a-z0-9à-ú -]/g, " ").replace(/\s+/g, " ").trim();
  if (kFrase.indexOf(" ") > 0) {
    /* (19.289.0) com ou sem a sigla entre parênteses no fim: "Regulamento do Imposto sobre Bens e Serviços (IBS)" ou
     * "… Serviços" casam com a mesma chamada */
    const vr = leiFraseVariantes(rotulo);
    const porNome = ls.filter((l) => leiChamadasDe(l).some((c) => !leiChamEhSigla(c)
      && leiFraseVariantes(c).some((k) => vr.indexOf(k) >= 0)));
    if (porNome.length) return porNome;
    /* (19.289.0) O REGULAMENTO PELA EMENTA: "Regulamento do IBS" é a lei cuja ementa diz "Regulamenta o Imposto sobre
     * Bens e Serviços (IBS)" (ou "Aprova o Regulamento do …"). A que ALTERA o regulamento ("Altera o Regulamento…")
     * não conta. Sem chamada nenhuma a escrever. */
    const objR = leiRegulamentoDoRotulo(rotulo);
    if (objR.length) {
      const porReg = ls.filter((l) => leiRegulamentoDaLei(l).chaves.some((k) => objR.indexOf(k) >= 0));
      if (porReg.length) return porReg;
    }
  }

  if (alvo.local) {
    cand = leisConstLocais(alvo, ls);
  } else if (alvo.especie === "constituicao") {
    /* O NOME NA BIBLIOTECA TAMBÉM PODE SER A SIGLA, sem a palavra
     * "Constituição" escrita por extenso em lugar nenhum — "CF 88",
     * "CF/88", "CRFB" são formas comuns de nomear a lei ao colá-la, e
     * "apelido" é um campo à parte que quase ninguém preenche se o
     * próprio nome já diz tudo. O CASO REAL: uma lei guardada como
     * "CF 88" não tinha "constitui" nem em nome nem em espécie, e o
     * apelido nunca tinha sido preenchido — a citação "art. 195, §7º,
     * da Constituição Federal" caía sempre em "não está na biblioteca",
     * mesmo com o texto certo guardado ali do lado. leiRotuloChave já
     * sabe reconhecer essas siglas para uma CITAÇÃO; aqui é o mesmo
     * reconhecimento aplicado ao NOME da lei guardada. */
    cand = ls.filter((l) =>
      /constitui/.test(leiTxtChave(l.especie) + " " + leiTxtChave(l.nome))
      || /^(cf|crfb)/.test(leiTxtChave(l.apelido))
      || leiRotuloChave(l.nome).especie === "constituicao")
      /* (19.298.0) a do estado nunca responde pela Federal, nem quando é a única guardada */
      .filter((l) => !leiConstLocalDaLei(l));
    /* "CF", "CF/88", "CRFB", "Constituição Federal" são a FEDERAL. Com
     * mais de uma lei "constitucional" na biblioteca (a estadual, por
     * exemplo), fica a que se apresenta como federal — a menos que o
     * rótulo já diga "estadual". Se ainda restar mais de uma, é dúvida. */
    if (cand.length > 1 && !/estad|municip|distrit/.test(leiTxtChave(rotulo))) {
      const federais = cand.filter((l) => {
        const nm = leiTxtChave(l.nome);
        if (/estad|municip|distrit|organica/.test(nm)) return false;
        return /federa|republica|brasil de 1988/.test(nm)
          || /^(cf|crfb)/.test(leiTxtChave(l.apelido))
          || /^(cf|crfb)\b/.test(nm);
      });
      if (federais.length) cand = federais;
    }
  } else if (alvo.sigla) {
    /* a sigla casa PRIMEIRO pelo APELIDO, que é campo que a pessoa
     * preencheu de propósito (ou mandou lembrar, ver
     * leiApelidoAdicionar) — e por isso a escolha dela ganha do que o
     * nome sugere: forçar "CTN" para outra lei tem de funcionar mesmo
     * que uma terceira tenha as iniciais parecidas. Nunca pelo nome
     * solto, senão "LEI" acharia todas. */
    const sg = leiTxtChave(alvo.sigla);
    cand = ls.filter((l) => leiTxtChave(l.apelido).split(/[\s/,]+/).indexOf(sg) >= 0);
    if (!cand.length) {
      /* sem apelido nenhum: as iniciais do título ("CTN" = Código
       * Tributário Nacional) e, para o nome por extenso, o título
       * inteiro dentro do nome guardado. Título por extenso só conta
       * com DUAS palavras ou mais — uma palavra solta ("lei") acharia
       * tudo. */
      const porIniciais = ls.filter((l) =>
        leiSiglasDoNome(l.nome).map((x) => leiTxtChave(x)).indexOf(sg) >= 0);
      if (porIniciais.length) cand = porIniciais;
      else if (sg.indexOf(" ") > 0) {
        cand = ls.filter((l) => leiTxtChave(l.nome).indexOf(sg) >= 0);
      }
    }
  } else if (alvo.numero) {
    /* (19.166.0) sem o zero à esquerda dos dois lados: a "LC 015/2009" guardada é a "LC nº 15/2009" citada */
    const semZero = (x) => String(x || "").replace(/[.]/g, "").replace(/^0+(?=\d)/, "");
    cand = ls.filter((l) => semZero(l.numero) === alvo.numero);
    /* lei colada sem cabeçalho não tem "numero" preenchido; o número
     * ainda costuma estar no nome que ela recebeu */
    if (!cand.length) {
      cand = ls.filter((l) => leiTxtChave(l.nome).replace(/[.]/g, "")
        .split(/[^0-9]+/).map(semZero).indexOf(alvo.numero) >= 0);
    }
    /* a espécie é o que separa a LC 101 da Lei 101 */
    if (cand.length > 1 && alvo.especie) {
      const pe = cand.filter((l) => leiEspecieChave(l.especie) === alvo.especie);
      if (pe.length) cand = pe;
    }
  }
  return cand;
}

function leiCasarRotulo(rotulo, lista) {
  const cand = leiCandidatosDoRotulo(rotulo, lista);
  if (cand.length === 1) return cand[0];
  /* (19.286.0) mais de uma: o que a citação diz, o ano e o lugar do edital desempatam (leiDesempatar) */
  if (cand.length > 1) { try { return leiCasarRotuloDetalhe(rotulo, lista).lei; } catch (e) { return null; } }
  return null;
}

/* =====================================================================
 * A CITAÇÃO QUE NOMEIA A LEI ALTERADORA (v18.79.0)
 *
 * "Art. 162, § 5º da LC N° 145/2024" — no material do CTM de Caruaru são
 * 56 linhas assim (LC 95/2022, 112/2023, 145/2024). A LC 145 é uma lei
 * curta que ALTEROU o CTM: o art. 162 é do CTM, com a redação que ela deu.
 * O app procurava "LC 145/2024" na biblioteca, não achava (ou achava a lei
 * curta, sem art. 162) e a citação ficava sem destino.
 *
 * QUEM FOI ALTERADO POR QUEM o app já sabe, sem texto novo: a fila de
 * alterações (v18.67.0) guarda em cada artigo a lei que o mudou
 * (alteracoes[n].historico[].fonte), e o texto compilado do Planalto traz
 * "(Redação dada pela Lei Complementar nº 145, de 2024)". A citação vai
 * para a lei alterada SÓ quando ela tem aquele artigo e a lei nomeada não
 * tem (ou não está na biblioteca) — e só se for UMA: duas, é dúvida.
 * ===================================================================== */
const LEI_RE_NOTA_ALTERACAO = /\(([^()]{0,160}?)(?:reda[çc][ãa]o\s+dada|inclu[íi]d[oa]s?|acrescentad[oa]s?|acrescid[oa]s?|alterad[oa]s?|renumerad[oa]s?)\s+pel[ao]s?\s+([^()]{3,120}?)\)/gi;
const leiMemoAlteradoras = new Map();
const leiMemoArtigos = new Map();
/* a chave comparável de uma lei citada: espécie + número ("complementar|145"); vazio se não der para saber */
function leiChaveDeEspecieNumero(rotulo) {
  const k = leiRotuloChave(rotulo);
  return k && k.especie && k.numero ? k.especie + "|" + k.numero : "";
}
/* as leis que alteraram l (chaves espécie|número): pelo histórico da fila de alterações e pelas notas do texto */
function leiAlteradorasDe(l) {
  if (!l) return new Set();
  const marca = l.id + "|" + String(l.texto || "").length + "|" + Object.keys(l.alteracoes || {}).length + "|" + String(l.atualizadaEm || l.atualizada || "");
  const ja = leiMemoAlteradoras.get(l.id);
  if (ja && ja.marca === marca) return ja.chaves;
  const chaves = new Set();
  const por = (fonte) => {
    String(fonte || "").split(/;\s*/).forEach((f) => { const k = leiChaveDeEspecieNumero(f); if (k) chaves.add(k); });
  };
  Object.keys(l.alteracoes || {}).forEach((n) => {
    const a = l.alteracoes[n] || {};
    por(a.fonteAlteracao); por(a.fonte);
    (a.historico || []).forEach((h) => por(h && h.fonte));
  });
  (l.anexos || []).forEach((x) => { por(x && x.fonteAlteracao); ((x && x.historico) || []).forEach((h) => por(h && h.fonte)); });
  const re = new RegExp(LEI_RE_NOTA_ALTERACAO.source, "gi");
  const s = String(l.texto || "");
  let m;
  while ((m = re.exec(s)) !== null) por(m[2]);
  leiMemoAlteradoras.set(l.id, { marca, chaves });
  return chaves;
}
/* a lei tem este artigo? (os efetivos: os acrescentados pela fila de alterações também) */
function leiTemArtigo(l, num) {
  if (!l || !num) return false;
  const marca = l.id + "|" + String(l.texto || "").length + "|" + Object.keys(l.alteracoes || {}).length;
  let ja = leiMemoArtigos.get(l.id);
  if (!ja || ja.marca !== marca) {
    const nums = new Set();
    try { leiArtigosEfetivos(l).forEach((a) => nums.add(leiNumNormal(a.num))); } catch (e) {}
    ja = { marca, nums };
    leiMemoArtigos.set(l.id, ja);
  }
  return ja.nums.has(leiNumNormal(num));
}
/* a lei que a alteradora citada alterou e que tem o artigo — uma só, senão null */
function leiAlteradaPor(rotulo, num, lista) {
  const k = leiChaveDeEspecieNumero(rotulo);
  if (!k || !num) return null;
  const cand = (lista || leisLista()).filter((l) => leiTemArtigo(l, num) && leiAlteradorasDe(l).has(k));
  return cand.length === 1 ? cand[0] : null;
}

/* =====================================================================
 * DE QUAL LEI É ESTA CITAÇÃO — UM LUGAR SÓ (v18.79.0)
 *
 * Os links (resumo, cartões, questões), a Cobertura e o mapa da lei
 * decidiam cada um do seu jeito — e o mapa nem decidia: contava qualquer
 * "art. 43" para a lei aberta. Agora a ordem é uma só:
 *  1. o vínculo fixado pela pessoa;
 *  2. a lei nomeada — salvo se ela não tem o artigo e é ALTERADORA de uma
 *     lei que tem (acima); nomeada e fora da biblioteca, idem;
 *  3. sem nome: a lei do tópico, se for uma;
 *  4. a lei nomeada antes no mesmo parágrafo (deduzida);
 *  5. senão, PERGUNTA. "Das leis do tópico, só uma tem este artigo" NÃO
 *     decide: a citação sem nome pode ser de uma terceira lei, fora do
 *     tópico — a regra "pergunta, não chuta" (teste L25) continua valendo.
 * Devolve { lei, ligada, motivo?, deduzida?, via? } (via: "alteradora").
 * ===================================================================== */
function leiResolverCitacao(c, lista, doTopico) {
  const dt = doTopico || [];
  const ls = lista || leisLista();
  const ligada = (l) => dt.some((x) => x.id === l.id);
  if (c && c.leiId) {
    const fixa = ls.filter((x) => x.id === c.leiId)[0];
    if (fixa) return { lei: fixa, ligada: ligada(fixa) };
    return { lei: null, motivo: "desconhecida" };
  }
  if (c && c.rotulo) {
    let l = null;
    try { l = leiCasarRotulo(c.rotulo, ls); } catch (e) { l = null; }
    if (!l || (c.num && !leiTemArtigo(l, c.num))) {
      let alt = null;
      try { alt = leiAlteradaPor(c.rotulo, c.num, ls); } catch (e) { alt = null; }
      if (alt && (!l || alt.id !== l.id)) return { lei: alt, ligada: ligada(alt), via: "alteradora", alteradora: c.rotulo };
    }
    if (l) return { lei: l, ligada: ligada(l) };
    return { lei: null, motivo: "desconhecida" };
  }
  /* (19.96.0) A LEI DO TÓPICO SÓ QUANDO TEM O ARTIGO. Com uma lei só ligada ao tópico, a citação sem lei ia para ela
   * sem conferir — e "art. 105" num tópico ligado à LC 101 (que termina no art. 75) abria a LC 101 dizendo "não achei o
   * art. 105". Sem o artigo, ela não serve: tenta a lei dita antes no parágrafo e, sem ela, pergunta. */
  if (dt.length === 1 && (!c || !c.num || leiTemArtigo(dt[0], c.num))) return { lei: dt[0], ligada: true };
  if (c && c.rotuloDeduzido) {
    let l = null;
    try { l = leiCasarRotulo(c.rotuloDeduzido, ls); } catch (e) { l = null; }
    if (l) return { lei: l, ligada: ligada(l), deduzida: true };
  }
  if (dt.length === 1) return { lei: null, motivo: "sem_artigo", doTopico: dt[0] };
  return { lei: null, motivo: dt.length ? "ambigua" : "vazia" };
}

/* =====================================================================
 * IDENTIFICAR A LEI PELO PRÓPRIO TEXTO
 *
 * Quem cola a lei já colou o cabeçalho junto na imensa maioria das
 * vezes. Ler dali o número e o ano poupa dois campos de formulário e,
 * mais importante, evita o erro de digitar "4.230".
 *
 * O DEFEITO QUE ISTO CONSERTA, com o relato inteiro: a Constituição
 * inteira foi colada do Planalto com Ctrl+A e gravada como "Emenda
 * Constitucional 106/2020 · 424 artigos".
 *
 * A CAUSA é a mesma que consertamos no comentário da questão, e é um
 * erro de projeto, não de expressão regular: procurar o nome em 1200
 * caracteres corridos acha MENÇÃO, não TÍTULO. O texto compilado do
 * Planalto vem cheio de "(Vide Emenda Constitucional nº 106, de 2020)"
 * e "(Redação dada pela Emenda Constitucional nº 132, de 2023)" —
 * anotações de vigência que o Planalto pendura no artigo. A primeira
 * delas ganhava da linha de título que estava ACIMA, porque a busca era
 * por primeira ocorrência, e a Constituição só era considerada quando
 * NADA mais casava.
 *
 * TRÊS MUDANÇAS, nesta ordem de importância:
 *
 * 1. TÍTULO MORA NO COMEÇO DA LINHA. A busca passa a ser linha a linha,
 *    e a linha de nota é descartada antes. "Vide" nunca começa um
 *    título, e um título nunca começa com parêntese.
 * 2. A CONSTITUIÇÃO É TESTADA PRIMEIRO. Ela é o único diploma cujo nome
 *    não tem número, então ela perdia para qualquer número que
 *    aparecesse antes. Sendo a mais citada das normas, era também a mais
 *    fácil de perder.
 * 3. O NÚMERO DE ARTIGOS DESMENTE O NOME. Emenda com 424 artigos não
 *    existe — a maior tem algumas dezenas. Quando a conta não fecha, a
 *    identificação é descartada em vez de gravada: um nome errado que
 *    parece certo é pior que nenhum nome.
 * ===================================================================== */

/* Linha de NOTA do Planalto, que não é título de norma nenhuma. */
const LEI_RE_NOTA =
  /^[\s("*]*(vide|reda[çc][ãa]o\s+dada|inclu[íi]d|revogad|acrescentad|renumerad|vig[êe]ncia|produ[çc][ãa]o\s+de\s+efeito|com\s+reda[çc][ãa]o)/i;

/* Emenda e medida provisória são normas CURTAS. Quando o texto colado
 * tem mais artigos do que isso, o nome lido é menção a uma emenda
 * dentro de outra norma — que é exatamente o caso da Constituição
 * compilada. */
const LEI_MAX_ARTIGOS_EMENDA = 60;

/* (19.228.0) sem nome reconhecido: a primeira linha que é título (nem número de página, nem sumário, nem artigo) */
function leiNomeDoTitulo(texto) {
  const L = String(texto || "").slice(0, 8000).split("\n").map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
  const x = L.find((s) => s.length >= 8 && s.length <= 140 && !/^\d{1,4}$/.test(s) && !LEI_RE_SUMARIO_TIT.test(s)
    && !LEI_RE_SUMARIO_LIDER.test(s) && !/^Art(?:igo)?\.?\s*\d/i.test(s));
  return x ? x.replace(/[.,;:]+$/, "") : (typeof t === "function" ? t("lei_nova_sem_nome") : "Lei sem nome");
}

function leiIdentificar(texto, quantosArtigos) {
  const cru = String(texto || "");
  /* as primeiras linhas, e não os primeiros 1200 caracteres: o título
   * de uma norma está nas primeiras linhas dela, e mais abaixo só há
   * menção */
  const linhas = cru.slice(0, 12000).split("\n")
    .map((x) => x.trim())
    .filter((x) => x && !LEI_RE_NOTA.test(x))
    .slice(0, 120);

  /* 1. A CONSTITUIÇÃO PRIMEIRO, e pelo título por extenso: "Constituição"
   * solto aparece no corpo de metade das leis ("nos termos desta
   * Constituição"), e por isso o teste exige o nome inteiro NO COMEÇO DA
   * LINHA. É o que faz "nos termos do art. 62 da Constituição Federal",
   * no preâmbulo de uma medida provisória, não virar a Constituição.
   *
   * Ela olha mais longe que a busca por espécie logo abaixo — 120 linhas
   * contra 40 — porque o texto compilado do Planalto traz um índice de
   * emendas antes do corpo, e foi justamente uma linha desse índice que
   * batizou a Constituição de "Emenda Constitucional 106/2020". Sendo o
   * título exato e ancorado, olhar mais longe aqui não custa precisão. */
  const ehCF = (x) => /^constitui[çc][ãa]o\s+(da\s+rep[úu]blica|federal)(?!\s*,?\s*(?:no\s+)?art)/i.test(x);   /* "Constituição Federal, art. 5º" é remissão na margem */
  const iCF = linhas.findIndex(ehCF);
  /* (19.298.0) A DO ESTADO: a linha de título ("CONSTITUIÇÃO DO ESTADO DE PERNAMBUCO", nada depois além do ano), antes de
   * qualquer linha da Federal — o PDF quebra "nos termos da / Constituição Federal…" e batizava a estadual de CF/88 */
  const iLoc = linhas.findIndex((x) => { const d = leiConstLocal(x); return !!d && !!d.uf && /^[\s,.()–-]*(?:(?:de\s+)?(?:19|20)\d{2})?[\s.()]*$/.test(x.replace(/\s+/g, " ").trim().slice(d.texto.length)); });
  if (iLoc >= 0 && (iCF < 0 || iLoc < iCF)) {
    const uf = leiConstLocal(linhas[iLoc]).uf, nomeUf = LEI_UFS[uf];
    const art = /^(?:BA|PB)$/.test(uf) ? "da" : /^(?:AC|AP|AM|CE|ES|MA|PA|PR|PI|RJ|RN|RS|TO)$/.test(uf) ? "do" : "de";
    return { especie: "Constituição", numero: "", ano: (linhas[iLoc].match(/\b(?:19|20)\d{2}\b/) || [""])[0],
             nome: "Constituição do Estado " + art + " " + nomeUf, curto: "CE/" + uf };
  }
  /* (19.299.0) com o título de outra lei ANTES, "Constituição Federal." é só o fim da ementa quebrado em duas linhas (a Lei
   * 12.037/2009 nascia "Constituição Federal de 1988"). A Constituição do Planalto só traz emendas antes do título dela. */
  const iOutra = linhas.findIndex((x) => /^[\s*#>_-]*(?:LEI|LEI\s+COMPLEMENTAR|DECRETO|DECRETO[\s-]LEI|MEDIDA\s+PROVIS[ÓO]RIA)\s+N[ºo°.]*\s*[\d.]+\s*,\s*DE\s+\d/i.test(x));
  const temCF = iCF >= 0 && !(iOutra >= 0 && iOutra < iCF);
  if (temCF) {
    return { especie: "Constituição", numero: "", ano: "1988",
             nome: "Constituição Federal de 1988", curto: "CF/88" };
  }
  /* O ADCT SOZINHO: a linha-título "ATO DAS DISPOSIÇÕES CONSTITUCIONAIS TRANSITÓRIAS" (linha inteira, nada mais) sem o título da
   * Constituição. Colado da página do Senado, o texto vem com o menu do site antes (visto no backup real) e antes não era
   * reconhecido. A Constituição inteira já saiu acima; uma menção no meio de um parágrafo não é linha-título. */
  if (linhas.some((x) => /^ato das disposi[çc][õo]es constitucionais transit[óo]rias\.?$/i.test(x))) {
    return { especie: "ADCT", numero: "", ano: "1988", nome: "ADCT - Ato das Disposições Constitucionais Transitórias", curto: "ADCT" };
  }

  /* 2. O TÍTULO NO COMEÇO DA LINHA */
  /* o "[\s*#>_-]*" na frente aceita o enfeite que vem de PDF e de
   * markdown ("**LEI Nº 8.666**", "# LEI...") sem abrir mão da âncora,
   * que é o que separa título de menção */
  const RE_TIT =
    /^[\s*#>_-]*(LEI|LEI\s+COMPLEMENTAR|DECRETO[\s-]?LEI|DECRETO|EMENDA\s+CONSTITUCIONAL|MEDIDA\s+PROVIS[ÓO]RIA)\s*(?:N?[ºo°.]?\s*)?([\d.]{3,9}|\d{1,2}(?=\s*,?\s*DE\s+))(?:\s*,?\s*DE\s+.{0,40}?(\d{4}))?/i;
  /* (19.228.0) AS NORMAS INFRALEGAIS: "RESOLUÇÃO CGIBS Nº 6, DE 30 DE ABRIL DE 2026" não era reconhecida, e a norma nascia
   * com o nome " — " (disciplina e tópico vazios). Resolução, portaria, instrução normativa, deliberação e ato
   * declaratório, com o órgão entre a espécie e o número ("CGIBS", "RFB", "SEFAZ/PE"), quando houver. */
  const RE_INFRA =
    /^[\s*#>_-]*(RESOLU[ÇC][ÃA]O|PORTARIA|INSTRU[ÇC][ÃA]O\s+NORMATIVA|DELIBERA[ÇC][ÃA]O|ATO\s+DECLARAT[ÓO]RIO(?:\s+INTERPRETATIVO)?)(\s+CONJUNTA)?(?:\s+([A-Z][A-Z0-9]{1,12}(?:\/[A-Z0-9]{1,10})?))?\s+N?[ºo°.]?\s*([\d.]{1,9})(?:\s*,?\s*DE\s+.{0,40}?(\d{4}))?/i;
  let m = null, infra = null;
  const ate = Math.min(linhas.length, 40);
  for (let i = 0; i < ate && !m && !infra; i++) { m = linhas[i].match(RE_TIT); if (!m) infra = linhas[i].match(RE_INFRA); }
  if (infra) {
    const esp = leiTxtChave(infra[1]);
    const bonitoI = /resolu/.test(esp) ? "Resolução" : /portaria/.test(esp) ? "Portaria" : /instru/.test(esp) ? "Instrução Normativa"
      : /delibera/.test(esp) ? "Deliberação" : /interpret/.test(esp) ? "Ato Declaratório Interpretativo" : "Ato Declaratório";
    const orgao = infra[3] && !/^n[ºo°]?$/i.test(infra[3]) ? infra[3].toUpperCase() : "";
    const numeroI = String(infra[4]).replace(/\.$/, "");
    const anoI = infra[5] || "";
    const nomeI = (bonitoI + (infra[2] ? " Conjunta" : "") + (orgao ? " " + orgao : "") + " " + numeroI + (anoI ? "/" + anoI : "")).trim();
    return { especie: bonitoI, numero: numeroI, ano: anoI, orgao, nome: nomeI, curto: nomeI };
  }
  if (!m) return null;

  /* 3. O NÚMERO DE ARTIGOS DESMENTE O NOME */
  const ehEmenda = /^(EMENDA|MEDIDA)/i.test(m[1]);
  if (ehEmenda) {
    const n = (quantosArtigos === undefined)
      ? leiArtigos(cru).length : quantosArtigos;
    if (n > LEI_MAX_ARTIGOS_EMENDA) return null;
  }

  const especie = m[1].toUpperCase().replace(/\s+/g, " ");
  const numero = String(m[2]).replace(/\.$/, "");
  const ano = m[3] || "";
  const bonito = { "LEI": "Lei", "LEI COMPLEMENTAR": "Lei Complementar",
    "DECRETO-LEI": "Decreto-Lei", "DECRETO LEI": "Decreto-Lei",
    "DECRETO": "Decreto", "EMENDA CONSTITUCIONAL": "Emenda Constitucional",
    "MEDIDA PROVISÓRIA": "Medida Provisória",
    "MEDIDA PROVISORIA": "Medida Provisória" }[especie] || "Lei";
  const curto = (bonito === "Lei Complementar" ? "LC " : bonito === "Lei" ? "Lei " : bonito + " ")
    + numero + (ano ? "/" + ano : "");
  return { especie: bonito, numero, ano, nome: curto.trim(), curto: curto.trim() };
}

/* ---------------------------------------------------------------------
 * PARTE 2 — A BIBLIOTECA
 * ------------------------------------------------------------------ */

/* SÍNCRONAS DE PROPÓSITO, mesmo com o IndexedDB por baixo (17.38.0): leiDe/leiGuardar/
 * leisLista e o que depende deles somam mais de cem pontos de uso espalhados por vários
 * arquivos — trocar por promessas ali quebraria a leitura de uma lei no meio de qualquer
 * tela. Antes de migrar (_leisCache ainda null), leem/escrevem o localStorage de sempre.
 * Depois de migrar, leisLerTudo devolve a cópia que já está em memória (leisIdbMigrar
 * carregou uma vez) e leisGravarTudo atualiza essa cópia na hora — quem chamou nunca
 * espera — e manda a gravação de verdade para o IndexedDB em segundo plano. Ver idb-leis.js. */
/* (19.291.0) as leis ainda estão chegando do IndexedDB? (a leitura começou e não terminou) — a tela diz "carregando",
 * não "nenhuma lei" */
function leisChegando() {
  try { return typeof IDB_GUARDA !== "undefined" && !!IDB_GUARDA.leis && !!IDB_GUARDA.leis.esperando; } catch (e) { return false; }
}
function leisLerTudo() {
  if (_leisCache) return _leisCache;
  try {
    const v = JSON.parse(localStorage.getItem(LEIS_CHAVE) || "{}");
    return v && typeof v === "object" ? v : {};
  } catch (e) { return {}; }
}

function leisGravarTudo(o) {
  leiPopGeracao++;
  /* (v19.19.0) as leis ainda estão chegando do IndexedDB: gravar agora trocaria todas pelas da memória (ver idb-guarda.js) */
  if (typeof idbGuardaPodeGravar === "function" && !idbGuardaPodeGravar("leis")) return false;
  if (_leisCache) {
    _leisCache = o || {};
    _leisGravando = leisIdbGravarTudo(_leisCache).catch((e) => {
      idbGuardaRecusou("leis", e);
      try { uiAlert(t("leis_sem_espaco")); } catch (e2) {}
    });
    return true;
  }
  try { localStorage.setItem(LEIS_CHAVE, JSON.stringify(o || {})); return true; }
  catch (e) {
    try { uiAlert(t("leis_sem_espaco")); } catch (e2) {}
    return false;
  }
}
/* começa a migração em segundo plano assim que LEIS_CHAVE existe — não trava nada */
if (typeof leisIdbMigrar === "function") {
  /* (v18.53.0) a leitura aberta ANTES de as leis chegarem desenhou os links como "sem lei": redesenha uma vez */
  Promise.resolve(leisIdbMigrar()).then(() => { try { leisMigrarNumOrdinal(); } catch (e) {}
    try { leisMigrarChamadas(); } catch (e) {}
    try { leisMigrarLugar(); } catch (e) {}
    try { if (typeof citRepintarAposLeis === "function") citRepintarAposLeis(); } catch (e) {}
    /* (19.159.0) o leitor das discursivas também */
    try { if (typeof dsRepintarAposLeis === "function") dsRepintarAposLeis(); } catch (e) {}
    /* (19.239.0) o trilho do lote de uma lei: sem as leis, ele não sabia de que lote eram os cartões da bancada */
    try { if (typeof bancAlvo !== "undefined" && bancAlvo && bancAlvo.lei && typeof bancAlvoPintar === "function") bancAlvoPintar(); } catch (e) {}
    /* (19.291.0) quanto as leis levaram para chegar (desde a abertura da página), e a biblioteca aberta "carregando"
     * se redesenha sozinha (depois das migrações acima: desenha as leis já arrumadas) */
    try {
      const ms = typeof performance !== "undefined" && performance.now ? Math.round(performance.now()) : -1;
      reg("DESEMPENHO", "leis chegaram do armazenamento", Object.keys(leisLerTudo()).length + " leis · " + ms + " ms desde a abertura da página");
    } catch (e) {}
    try { if (typeof leiBibPintar === "function" && $("dlgLeiBib") && $("dlgLeiBib").open) leiBibPintar(); } catch (e) {} });
}

function leisHojeISO() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0")
    + "-" + String(d.getDate()).padStart(2, "0");
}

/* O id é derivado do nome, não sorteado: colar a mesma lei duas vezes
 * tem de cair no mesmo registro, senão a biblioteca enche de "Lei 4.320"
 * repetida e o vínculo com os tópicos se parte. */
function leiId(nome) {
  return "lei_" + String(nome || "sem-nome").toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
}

function leiDe(id) {
  const r = leisLerTudo()[String(id)];
  return r || null;
}

/* A NOTA DE UM ARTIGO — "Art. 151, isenção para exportação" — mora no
 * próprio registro da lei, um mapa por número normalizado
 * ("notasArtigos"), pelo mesmo mecanismo de merge que já guarda "onde
 * parei" e os capítulos lidos. Sem tabela nova, sem chave composta: o
 * número já é único DENTRO de uma lei (a ambiguidade do art. repetido
 * entre corpo e ADCT é resolvida no leitor, não aqui — a nota vale para
 * a primeira ocorrência, que é a que qualquer citação de fora aponta). */
function leiNotaDe(idLei, num) {
  return leiNotaDeEm(leiDe(idLei), num);
}

/* A MESMA CONSULTA, SOBRE UMA LEI JÁ EM MÃO. leiNotaDe(id, n) relê e
 * parseia a biblioteca INTEIRA do localStorage a cada chamada — e o
 * leitor pergunta uma vez por artigo (e duas por pintura). Numa
 * Constituição de 424 artigos isso eram ~865 leituras+parses por abertura,
 * dois terços do tempo que a tela ficava parada (medido: 467 de 717 ms).
 * Quem já tem o registro da lei passa por aqui. */
function leiNotaDeEm(l, num) {
  if (!l || !l.notasArtigos) return "";
  return l.notasArtigos[leiNumNormal(num)] || "";
}

/* (19.218.0) O GANCHO DE UMA REFERÊNCIA — o que ela diz, numa linha, AO LADO dela.
 * Quem lê uma lei longa tropeça em "nos termos do art. 195", "ressalvado o inciso V", "art. 149-B, II, da CF" e tem de
 * voltar (ou abrir a prévia) para lembrar do que se trata. O gancho responde ali mesmo: a NOTA que a pessoa escreveu
 * para o artigo, se houver; sem nota, a primeira linha do próprio trecho citado ("II - imunidades"), limpa das
 * remissões de redação ("(Incluído pela Emenda…)") e curta. Sem o artigo na biblioteca, nada (não se inventa). */
let leiGanchoCache = new Map();
function leiGanchoArtigos(l) {
  const k = l.id + "|" + String(l.texto || "").length + "|" + Object.keys(l.alteracoes || {}).length;
  let v = leiGanchoCache.get(k);
  if (!v) {
    v = new Map();
    try { leiArtigosEfetivos(l).forEach((a) => { if (a && !v.has(a.num)) v.set(a.num, a); }); } catch (e) {}
    if (leiGanchoCache.size > 8) leiGanchoCache.clear();
    leiGanchoCache.set(k, v);
  }
  return v;
}
function leiGanchoLimpar(s) {
  return String(s == null ? "" : s)
    .replace(/==[!?§*~@]?/g, "")
    .replace(/\(\s*(?:Inclu[íi]d|Reda[çc][ãa]o\s+dada|Vide|Acrescid|Renumerad|Vig[êe]ncia|Regulamento|Promulga|Revogad|Vetad|Produ[çc][ãa]o\s+de\s+efeito)[^)]*\)/gi, "")
    .replace(/\s+/g, " ").trim()
    .replace(/^([IVXLCDM]+)\s*[-–—]\s*/, "$1 – ")
    .replace(/[\s;:,]+$/, "");
}
function leiGanchoCortar(s, max) {
  const m = max || 70;
  const x = String(s || "");
  if (x.length <= m) return x;
  const corte = x.slice(0, m - 1);
  const esp = corte.lastIndexOf(" ");
  return (esp > m * 0.6 ? corte.slice(0, esp) : corte).replace(/[\s,;:.]+$/, "") + "…";
}
/* { de: "nota" | "lei", texto } ou null. sub: a citação (num, incisos, paragrafos, alineas) */
function leiGancho(l, sub, max) {
  if (!l || !sub || !sub.num) return null;
  const nota = leiNotaDeEm(l, sub.num);
  if (nota) return { de: "nota", texto: nota };
  const art = leiGanchoArtigos(l).get(sub.num);
  if (!art || !art.texto || art.revogado) return null;
  const linhas = String(art.texto).split("\n");
  let un = [];
  try { un = leiAcharUnidades(art.texto, sub) || []; } catch (e) { un = []; }
  let txt = "";
  if (un.length) {
    /* a primeira linha de cada parte citada (o inciso, não as alíneas dele); duas no máximo */
    txt = un.slice(0, 2).map((u) => leiGanchoLimpar(linhas[u.linha])).filter(Boolean).join(" · ");
  } else {
    const primeira = linhas.find((x) => String(x).trim()) || "";
    txt = leiGanchoLimpar(primeira).replace(/^Art\.?\s*[\dº°ª]+(?:[-–][A-Z]{1,2})?\s*[º°ª]?\s*[.\-–]?\s*/i, "");
  }
  if (!txt) return null;
  return { de: "lei", texto: leiGanchoCortar(txt, max || 70) };
}

/* (v18.83.0) "JÁ VI ESTE ARTIGO" — marcado à mão (ou pela fila dos nunca vistos), no próprio registro da lei, como as notas */
function leiArtigoVistoMarcar(idLei, num, sim) {
  const l = leiDe(idLei);
  if (!l) return false;
  const v = Object.assign({}, l.artVistos || {});
  const n = leiNumNormal(num);
  if (sim === false) delete v[n]; else v[n] = leisHojeISO();
  return !!leiGuardar({ id: idLei, artVistos: v });
}

function leiNotaGuardar(idLei, num, texto) {
  const l = leiDe(idLei);
  if (!l) return false;
  const notas = Object.assign({}, l.notasArtigos || {});
  const n = leiNumNormal(num);
  const limpo = String(texto || "").trim();
  /* salvar vazio APAGA a nota que existia: vai para a lixeira (lixeira.js) */
  if (!limpo && notas[n]) {
    try {
      lixJogar({ tipo: "nota", via: "artigo", motivo: "vazio", rotulo: String(notas[n]).slice(0, 80),
        onde: (l.nome || idLei) + " · art. " + n, dados: { lei: idLei, num: n, texto: notas[n] } });
    } catch (e) {}
  }
  if (limpo) notas[n] = limpo; else delete notas[n];
  return !!leiGuardar({ id: idLei, notasArtigos: notas });
}

/* A NOTA DE UM TRECHO — diferente da nota de artigo acima: em vez de uma
 * frase sobre o artigo inteiro, é uma anotação presa a um PEDAÇO
 * selecionado do texto (a marca "nota", `==@...==`, ver MAT_MARCAS em
 * material.js). Mesmo padrão de "dica" nos resumos (matChaveDica/
 * matGravarDica): a chave é o texto NORMALIZADO do trecho, não a
 * posição — sobrevive a reler a lei, a marcar de novo, a mudar de
 * aparelho. `notasTrechos` é uma lista (não um mapa) porque o mesmo
 * trecho normalizado, em teoria, pode aparecer marcado em mais de um
 * lugar da lei; `matChaveDica` já corta para 120 caracteres, suficiente
 * para distinguir na prática. */
function leiNotaTrechoDe(idLei, trecho) {
  return leiNotaTrechoDeEm(leiDe(idLei), trecho);
}

/* idem, sobre uma lei já em mãos (ver leiNotaDeEm) */
function leiNotaTrechoDeEm(l, trecho) {
  if (!l || !l.notasTrechos) return null;
  const k = matChaveDica(trecho);
  return l.notasTrechos.find((n) => n.k === k) || null;
}

function leiNotaTrechoGuardar(idLei, trecho, texto) {
  const l = leiDe(idLei);
  if (!l) return false;
  const k = matChaveDica(trecho);
  const anterior = (l.notasTrechos || []).filter((n) => n.k === k)[0];
  const lista = (l.notasTrechos || []).filter((n) => n.k !== k);
  const limpo = String(texto || "").trim();
  /* salvar vazio APAGA a nota que existia: vai para a lixeira (lixeira.js) */
  if (!limpo && anterior && anterior.texto) {
    try {
      lixJogar({ tipo: "nota", via: "trecho", motivo: "vazio", rotulo: String(anterior.texto).slice(0, 80),
        onde: (l.nome || idLei) + " · " + String(anterior.trecho || trecho).slice(0, 50),
        dados: { lei: idLei, trecho: anterior.trecho || String(trecho).slice(0, 300), texto: anterior.texto } });
    } catch (e) {}
  }
  if (limpo) {
    lista.push({ k, trecho: String(trecho || "").slice(0, 300), texto: limpo,
                 criado: new Date().toISOString() });
  }
  return !!leiGuardar({ id: idLei, notasTrechos: lista });
}

function leisLista() {
  const tudo = leisLerTudo();
  return Object.keys(tudo).map((k) => tudo[k])
    .sort((a, b) => String(a.nome || "").localeCompare(String(b.nome || "")));
}

/* Criar ou atualizar. Object.assign sobre o que já existe, pelo mesmo
 * motivo de sempre: gravar o texto não pode apagar o link da fonte, e
 * gravar a fonte não pode apagar onde a pessoa parou. */
function leiGuardar(dados, gravar) {
  if (!dados) return null;
  const id = dados.id || leiId(dados.nome || (leiIdentificar(dados.texto) || {}).nome);
  const tudo = leisLerTudo();
  const antigo = tudo[id] || {};
  const r = Object.assign({
    id,
    nome: "",
    apelido: "",
    especie: "",
    numero: "",
    ano: "",
    fonte: "",
    consultadaEm: "",
    versao: "",
    texto: "",
    topicos: [],
    parei: "",
    pareiEm: "",
    blocos: {},          /* {nomeDoBloco: "2026-08-20"} */
    alteracoes: {},       /* {numArtigo: {texto, fonteAlteracao, data, revogado?}} */
    repetidosOk: [],      /* números repetidos que a pessoa conferiu e mandou MANTER */
    criado: new Date().toISOString(),
  }, antigo, dados, { id, tocado: new Date().toISOString() });
  /* (19.284.0) `chamadas` é a lista; `apelido` (só siglas) sai dela. Quem ainda grava só o apelido (código antigo,
   * vincular à força, testes) acrescenta siglas sem apagar os nomes populares que já estavam na lista */
  if (Array.isArray(dados.chamadas)) r.chamadas = leiChamLimpar(dados.chamadas, r);
  /* só quando o apelido MUDOU: quem regrava a lei inteira (Object.assign({}, l, …)) manda o mesmo apelido de volta, e
   * refazer a lista aí mudava o registro à toa — o desenho guardado da lei era jogado fora a cada abertura */
  else if (dados.apelido !== undefined && String(dados.apelido || "") !== String(antigo.apelido || "")) {
    const frases = leiChamadasDe(antigo).filter((x) => !leiChamEhSigla(x));
    r.chamadas = leiChamLimpar(frases.concat(leiChamadasDoApelido(dados.apelido, r)), r);
  }
  if (Array.isArray(r.chamadas)) r.apelido = leiApelidoDasChamadas(r.chamadas);
  /* (19.285.0) a lei NOVA já nasce com o lugar achado (fonte, nome, cabeçalho); a pessoa confere na janela "De onde veio" */
  if (!antigo.id && LEI_ESFERAS.indexOf(r.esfera) < 0 && dados.esfera === undefined) {
    try {
      const g = leiLugarDetectar(r);
      if (g.esfera) {
        Object.assign(r, { esfera: g.esfera, uf: g.uf, municipio: g.municipio, orgao: g.orgao || "" });
        if (!String(r.ente || "").trim() && leiEnteDoLugar(g)) r.ente = leiEnteDoLugar(g);
      }
    } catch (e) {}
  }
  r.topicos = (r.topicos || []).filter((x, i, a) => x && a.indexOf(x) === i);
  /* a marca ~~…~~ do tachado (leiMarcarTachado) é só da colagem: nunca é guardada */
  if (typeof r.texto === "string" && r.texto.indexOf("~~") >= 0) r.texto = leiTirarMarcasTachado(r.texto);
  tudo[id] = r;
  if (!leisGravarTudo(tudo)) return null;
  if (gravar) gravar(LEIS_CHAVE, JSON.stringify(tudo));
  return r;
}

/* =====================================================================
 * CONSULTAR A LEI ALTERADA (G6) — só leitura; nada aqui grava.
 *
 * Uma emenda (ou lei que altera outra) traz só PARTE de cada artigo alterado: o resto vem como "…". Quem estuda precisa
 * ler o trecho correspondente na lei alterada. Estas funções acham a lei alterada NA BIBLIOTECA (sem exigir que ela esteja
 * ligada ao tópico), o artigo dela, e dizem a que dispositivos (caput, §§, incisos) pertence cada "…".
 * ===================================================================== */
const LEI_RE_ADCT = /disposi[çc][õo]es\s+constitucionais\s+transit[óo]rias|\bADCT\b/i;
let leiSecMemo = { k: "", v: null };
function leiSecoes(texto) {
  const tx = String(texto || "");
  const k = tx.length + ":" + tx.slice(0, 40) + ":" + tx.slice(-40);
  if (leiSecMemo.k === k) return leiSecMemo.v;
  const est = leiEstruturaLei(tx);
  const no = est.raiz.filter((n) => !n.virtual && n.total > 0).find((n) => LEI_RE_ADCT.test(String(n.rotulo || n.nome || "")));
  const v = { est, adct: no ? { de: no.de, ate: no.ate } : null };
  leiSecMemo = { k, v };
  return v;
}
/* os artigos de uma seção: "adct" (a divisão ATO DAS DISPOSIÇÕES…), "corpo" (o resto) ou "tudo" — a numeração REPETE entre o
 * corpo e o ADCT (há dois "art. 43"), então o número sozinho não basta */
function leiArtigosDaSecao(texto, secao) {
  const s = leiSecoes(texto);
  const dentro = (i) => !!s.adct && i >= s.adct.de && i <= s.adct.ate;
  return s.est.artigos.filter((a, i) => (secao === "adct" ? dentro(i) : secao === "corpo" ? !dentro(i) : true));
}
/* "Constituição Federal", "ADCT" ou "Lei nº 5.172/1966" (o que leiAlvoDaAlteracao devolve) → a lei da biblioteca que pode ser
 * essa, da mais provável para a menos: [{ id, nome, confianca: "alta"|"media", motivo, tamanho }] */
function leiAlvosCandidatos(alvo, leis) {
  const curto = String((alvo && alvo.curto) || "");
  const lista = leis || (typeof leisLista === "function" ? leisLista() : []);
  const sem = (v) => String(v || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
  const dig = (v) => String(v || "").replace(/\D/g, "").replace(/^0+/, "");
  const out = [];
  const m = curto.match(/^(.+?)\s+n[ºo°.]*\s*([\d.]+(?:-\d+)?)(?:\/(\d{4}))?$/i);
  lista.forEach((l) => {
    const tx = String(l.texto || "");
    if (!tx.trim()) return;
    let x = null;
    try { x = leiIdentificar(tx); } catch (e) {}
    const base = { id: l.id, nome: l.nome || l.id, tamanho: tx.length };
    if (curto === "Constituição Federal") {
      if (x && x.especie === "Constituição") out.push(Object.assign(base, { confianca: "alta", motivo: "identificada pelo texto como a Constituição" }));
    } else if (curto === "ADCT") {
      const soAdct = (LEI_RE_ADCT.test(String(l.nome || "")) || !!(x && x.especie === "ADCT")) && !(x && x.especie === "Constituição");
      if (soAdct) out.push(Object.assign(base, { confianca: "alta", motivo: "lei separada do ADCT" }));
      else if (x && x.especie === "Constituição" && leiSecoes(tx).adct) out.push(Object.assign(base, { confianca: "media", motivo: "o ADCT é uma divisão da Constituição" }));
    } else if (m && x) {
      /* (19.284.0) a Resolução CGIBS 6 não é a Resolução CMN 6: com o órgão dos dois lados, ele tem de bater */
      if (alvo && alvo.orgao && x.orgao && sem(alvo.orgao) !== sem(x.orgao)) return;
      const espOk = sem(x.especie) === sem(m[1]);
      const numOk = dig(x.numero) === dig(m[2]);
      const anoOk = !m[3] || !x.ano || String(x.ano) === m[3];
      if (espOk && numOk && anoOk) out.push(Object.assign(base, { confianca: "alta", motivo: "número e ano batem" }));
      else if (numOk && anoOk) out.push(Object.assign(base, { confianca: "media", motivo: "mesmo número, outra espécie" }));
    }
  });
  const peso = (c) => (c.confianca === "alta" ? 0 : 1);
  return out.sort((a, b) => peso(a) - peso(b) || b.tamanho - a.tamanho);
}
/* o artigo da lei alterada (o objeto de leiEstruturaLei) para um bloco de alteração; alvoCurto vem de leiAlvoDaAlteracao */
function leiArtigoDoAlvo(leiAlvo, alvoCurto, num) {
  if (!leiAlvo || !leiAlvo.texto) return null;
  const n = leiNumNormal(num);
  let idAlvo = null;
  try { idAlvo = leiIdentificar(leiAlvo.texto); } catch (e) {}
  const soAdct = (LEI_RE_ADCT.test(String(leiAlvo.nome || "")) || !!(idAlvo && idAlvo.especie === "ADCT")) && !leiSecoes(leiAlvo.texto).adct;
  const secao = alvoCurto === "ADCT" ? (soAdct ? "tudo" : "adct") : (alvoCurto === "Constituição Federal" ? "corpo" : "tudo");
  return leiArtigosDaSecao(leiAlvo.texto, secao).find((a) => a.num === n) || null;
}
/* a lista plana de dispositivos de um artigo: caput + § / incisos / alíneas, cada um com o endereço (chave) */
function leiDispositivos(textoArtigo) {
  const est = leiEstruturaArtigo(textoArtigo);
  return [{ tipo: "caput", chave: "caput", rotulo: "", texto: est.caput.texto, nivel: 0 }].concat(
    est.unidades.map((u) => ({ tipo: u.tipo, chave: u.chave, rotulo: u.rotulo, texto: u.texto, nivel: u.nivel || 1 })));
}
function leiDescreverLacuna(entradas) {
  const rot = (e) => String(e.rotulo || e.chave).replace(/\s*[-–—.]\s*$/, "").trim();
  const set = new Set(entradas.map((e) => e.chave));
  /* só os dispositivos de TOPO da lacuna: o filho ("I>a") já está dentro do pai ("I") quando o pai também faz parte dela */
  const topo = entradas.filter((e) => e.chave === "caput" || !(e.chave.indexOf(">") >= 0 && set.has(e.chave.slice(0, e.chave.lastIndexOf(">")))));
  const grupos = [];
  topo.forEach((e) => {
    const g = grupos[grupos.length - 1];
    if (g && g.tipo === e.tipo) g.itens.push(e); else grupos.push({ tipo: e.tipo, itens: [e] });
  });
  const txt = grupos.map((g) => {
    if (g.tipo === "caput") return "caput";
    const r = g.itens.map(rot);
    const par = r.length >= 2 && r.every((x) => /^§/.test(x));
    const ult = par ? r[r.length - 1].replace(/^§\s*/, "") : r[r.length - 1];
    let d = r.length >= 3 ? r[0] + " a " + ult : (r.length === 2 ? r[0] + " e " + ult : r[0]);
    if (par) d = d.replace(/^§/, "§§");
    return d;
  });
  return txt.join(", ");
}
/* AS LACUNAS DE UM BLOCO: as marcas de omissão ("…", fileira de pontos, [...]) do artigo citado na emenda, cada uma com os
 * dispositivos do artigo-alvo que ela representa. Lê o bloco na ordem em que está escrito; cada dispositivo escrito (caput,
 * § 4º, inciso II…) tem as marcas que vêm nele:
 *   · dispositivo SEM texto ("§ 1º ....", "Art. 43. …"): a 1ª marca é o texto dele — e dos seus filhos — omitido;
 *   · as demais marcas (linhas só de pontos) são o que vem DEPOIS dele, até o próximo dispositivo escrito.
 * O que sobra sem marca (o "§ 1º" seguido direto do "§ 2º" escrito) é listado à parte (semMarcador). Nada é adivinhado
 * por contagem: cada marca do texto vira exatamente uma lacuna, na ordem. */
function leiLacunasDoBloco(corpo, textoAlvo) {
  const s0 = String(corpo || "").replace(/[”"]/g, " ");
  const marcas = (s0.match(new RegExp(LEI_RE_OMISSAO.source, "g")) || []).length;
  const s = s0.replace(new RegExp(LEI_RE_OMISSAO.source, "g"), " " + LEI_OMITIDO + " ");
  const est = leiEstruturaArtigo(s, { fragmento: true });
  const L = leiDispositivos(textoAlvo);
  const pos = {};
  L.forEach((d, p) => { if (pos[d.chave] === undefined) pos[d.chave] = p; });
  const conta = (tx) => (String(tx || "").split(LEI_OMITIDO).length - 1);
  const real = (tx) => String(tx || "").split(LEI_OMITIDO).join("").replace(/\((?:NR|AC)\)/gi, "").replace(/[^A-Za-zÀ-ú0-9]/g, "").length > 2;
  const fichas = [{ chave: "caput", texto: est.caput.texto }].concat(est.unidades.map((u) => ({ chave: u.chave, texto: u.texto })));
  const mostradas = {};
  fichas.forEach((f) => { if (real(f.texto)) mostradas[f.chave] = true; });
  const descendentes = (p) => { let k = p + 1; while (k < L.length && L[k].chave.indexOf(L[p].chave + ">") === 0) k++; return k; };
  const lacunas = [];
  const semMarcador = [];
  let k = 0;
  fichas.forEach((f, fi) => {
    const p = pos[f.chave];
    const nMarcas = conta(f.texto);
    let proxima = L.length;
    for (let x = fi + 1; x < fichas.length; x++) { if (pos[fichas[x].chave] !== undefined) { proxima = pos[fichas[x].chave]; break; } }
    const propria = !real(f.texto) && nMarcas >= 1 ? 1 : 0;
    let inicio = p === undefined ? proxima : p + 1;
    if (propria) {
      let entradas = [];
      if (p !== undefined) { const fim = descendentes(p); entradas = L.slice(p, fim).filter((d) => !mostradas[d.chave]); inicio = fim; }
      lacunas.push({ k: k++, tipo: "propria", chave: f.chave, entradas, n: entradas.length, descricao: entradas.length ? leiDescreverLacuna(entradas) : "" });
    }
    const gaps = nMarcas - propria;
    const resto = p === undefined ? [] : L.slice(Math.min(inicio, proxima), proxima).filter((d) => !mostradas[d.chave]);
    for (let g = 0; g < gaps; g++) {
      const entradas = g === 0 ? resto : [];
      lacunas.push({ k: k++, tipo: "depois", chave: f.chave, entradas, n: entradas.length, descricao: entradas.length ? leiDescreverLacuna(entradas) : "" });
    }
    if (gaps === 0 && resto.length) semMarcador.push({ k: -1, tipo: "sem_marca", chave: f.chave, entradas: resto, n: resto.length, descricao: leiDescreverLacuna(resto), semMarcador: true });
  });
  const bloco = leiLerBlocoAlterado(corpo);
  return { lacunas, semMarcador, marcadores: marcas, casou: lacunas.length === marcas, bloco, mostradas, dispositivos: L };
}
/* O artigo-alvo como a pessoa vai LER na consulta: os dispositivos com a etiqueta "alterado" (a emenda escreve) ou "fora"
 * (não está na emenda: vem da lei alterada). incorpora = a lei da biblioteca JÁ traz a redação da emenda (texto compilado);
 * senão, o artigo é o MESCLADO (prévia: a emenda dentro do artigo da biblioteca). Nada é gravado. */
function leiArtigoParaConsulta(corpo, textoAlvo) {
  const info = leiLacunasDoBloco(corpo, textoAlvo);
  /* só letras e números: aspas curvas x retas, pontuação e espaços diferem entre o texto da emenda e o compilado */
  const norm = (s) => leiNormalizaComparacao(String(s || "").replace(/\((?:NR|AC|Redação[^)]*|Incluíd[^)]*)\)/gi, "")).toLowerCase().replace(/[^a-z0-9à-ú]/g, "");
  const base = norm(textoAlvo);
  const consta = (tx) => { const f = norm(tx); return f.length > 0 && base.indexOf(f.slice(0, 80)) >= 0 && base.indexOf(f.slice(-60)) >= 0; };
  const tocadas = info.bloco.unidades.filter((u) => u.acao === "nr" || u.acao === "ac" || u.acao === "sem");
  const comCaput = info.bloco.caputTexto && info.bloco.caputAcao === "nr" ? [{ texto: info.bloco.caputTexto }] : [];
  const conferir = tocadas.concat(comCaput);
  const incorpora = conferir.length > 0 && conferir.every((u) => consta(u.texto));
  let texto = textoAlvo, mesclou = false;
  if (!incorpora) { const m = leiMesclarFragmento(textoAlvo, info.bloco); texto = m.texto; mesclou = m.mudou > 0; }
  const disp = leiDispositivos(texto).map((d) => Object.assign({}, d, { etiqueta: info.mostradas[d.chave] ? "alterado" : "fora" }));
  return { dispositivos: disp, incorpora, mesclou, texto, lacunas: info.lacunas, semMarcador: info.semMarcador, casou: info.casou };
}

/* O CAMINHO DE VOLTA: quais leis da biblioteca ALTERAM esta (e em que artigos). Devolve
 * { "corpo|145": [{ id, nome, curto, rotulo, num }], "adct|124": [...], "tudo|5": [...] } — a chave é seção|número do artigo
 * ALTERADO nesta lei; rotulo/num são do artigo PRÓPRIO da lei alteradora que o altera ("Art. 1º"). Com memo: o custo é ler
 * cada lei da biblioteca que tem artigo entre aspas, uma vez, até algum texto mudar. */
let leiRecebidasMemo = { k: "", v: null };
function leiAlteracoesRecebidas(leiAlvo, leis) {
  if (!leiAlvo || !String(leiAlvo.texto || "").trim()) return {};
  const lista = leis || (typeof leisLista === "function" ? leisLista() : []);
  const k = leiAlvo.id + "|" + lista.map((x) => x.id + ":" + (x.tocado || "") + ":" + String(x.texto || "").length).join(",");
  if (leiRecebidasMemo.k === k) return leiRecebidasMemo.v;
  const out = {};
  const temAdct = !!leiSecoes(leiAlvo.texto).adct;
  lista.forEach((x) => {
    if (x.id === leiAlvo.id) return;
    const tx = String(x.texto || "");
    if (!/^\s*[“"«]\s*Art/m.test(tx)) return;
    let cit = null;
    try { cit = leiLerCitacoes(tx.split("\n"), {}); } catch (e) { return; }
    let curtoX = x.nome || x.id;
    try { const idn = leiIdentificar(tx); if (idn && idn.curto) curtoX = idn.curto; } catch (e) {}
    cit.blocos.forEach((b) => {
      if (!b.alvo || !b.alvo.curto || !b.trechos.length) return;
      if (!leiAlvosCandidatos(b.alvo, [leiAlvo]).length) return;
      const secao = b.alvo.curto === "ADCT" ? (temAdct ? "adct" : "tudo") : (b.alvo.curto === "Constituição Federal" ? "corpo" : "tudo");
      const num = leiNumNormal(String(b.rotulo || "").replace(/^Art\.?\s*/i, ""));
      b.trechos.forEach((tr) => tr.artigos.forEach((ar) => {
        const kk = secao + "|" + ar.num;
        (out[kk] = out[kk] || []);
        if (!out[kk].some((y) => y.id === x.id && y.num === num)) out[kk].push({ id: x.id, nome: x.nome || x.id, curto: curtoX, rotulo: b.rotulo, num });
      }));
    });
  });
  leiRecebidasMemo = { k, v: out };
  return out;
}
/* o que UMA lei alteradora faz, por alvo, para o relatório: quantos artigos, qual lei a biblioteca oferece e quantos artigos a
 * lei consultada JÁ traz (texto compilado) */
function leiAlteracoesDe(l, leis) {
  const tx = String((l && l.texto) || "");
  if (!/^\s*[“"«]\s*Art/m.test(tx)) return [];
  const lista = (leis || (typeof leisLista === "function" ? leisLista() : [])).filter((x) => x.id !== l.id);
  let cit = null;
  try { cit = leiLerCitacoes(tx.split("\n"), {}); } catch (e) { return []; }
  const por = {};
  cit.blocos.forEach((b) => {
    if (b.recusado || !b.alvo || !b.alvo.curto || !b.trechos.length) return;
    const cu = b.alvo.curto;
    if (!por[cu]) {
      const cands = leiAlvosCandidatos(b.alvo, lista);
      por[cu] = { curto: cu, artigos: 0, comLacuna: 0, jaTrazem: 0, candidata: cands[0] || null, achados: 0 };
    }
    const p = por[cu];
    const leiC = p.candidata ? lista.find((x) => x.id === p.candidata.id) : null;
    const lns = tx.split("\n");
    b.trechos.forEach((tr) => {
      const cortes = tr.artigos.map((a) => a.linha);
      tr.artigos.forEach((ar, i) => {
        p.artigos++;
        if (!leiC) return;
        const art = leiArtigoDoAlvo(leiC, cu, ar.num);
        if (!art) return;
        p.achados++;
        const fim = i + 1 < cortes.length ? cortes[i + 1] - 1 : tr.fim;
        const seg = lns.slice(ar.linha - 1, fim).join("\n");
        try {
          const info = leiLacunasDoBloco(seg, art.texto);
          if (info.lacunas.length || info.semMarcador.length) p.comLacuna++;
          if (leiArtigoParaConsulta(seg, art.texto).incorpora) p.jaTrazem++;
        } catch (e) {}
      });
    });
  });
  return Object.keys(por).map((k) => por[k]);
}

/* ---- a IDENTIDADE GUARDADA × a IDENTIDADE DO TEXTO ----
 * Versões antigas batizaram leis pela linha errada (a Constituição inteira ficou como "Emenda Constitucional 106/2020").
 * Um campo guardado que EXISTE e discorda do que o texto diz é divergência; campo vazio é falta de dado, não conflito. */
const LEI_IDENT_RECIBO = "eac_lei_ident_recibo";
function leiIdentidadeDivergente(l) {
  const tx = String((l && l.texto) || "");
  if (!tx.trim()) return null;
  let x = null;
  try { x = leiIdentificar(tx); } catch (e) {}
  if (!x) return null;
  const dig = (v) => String(v || "").replace(/\D/g, "").replace(/^0+/, "");
  const esp = (v) => String(v || "").toLowerCase().replace(/\s+/g, " ").trim();
  const diverge = (!!dig(l.numero) && dig(x.numero) !== dig(l.numero))
    || (!!l.ano && !!x.ano && String(x.ano) !== String(l.ano))
    || (!!esp(l.especie) && !!esp(x.especie) && esp(l.especie) !== esp(x.especie));
  if (!diverge) return null;
  return { de: { especie: l.especie || "", numero: l.numero || "", ano: l.ano || "" },
    para: { especie: x.especie || "", numero: x.numero || "", ano: x.ano || "" } };
}
function leiIdentidadesDivergentes() {
  return leisLista().map((l) => {
    const d = leiIdentidadeDivergente(l);
    return d ? { id: l.id, nome: l.nome, de: d.de, para: d.para } : null;
  }).filter(Boolean);
}
/* corrige TODAS as divergentes (só os campos especie/numero/ano; o nome, o id, o texto e os vínculos não mudam) e guarda o
 * recibo do que havia antes, para desfazer */
function leiCorrigirIdentidades() {
  const lista = leiIdentidadesDivergentes();
  const recibo = lista.map((x) => ({ id: x.id, de: x.de }));
  lista.forEach((x) => leiGuardar({ id: x.id, especie: x.para.especie, numero: x.para.numero, ano: x.para.ano }));
  try { localStorage.setItem(LEI_IDENT_RECIBO, JSON.stringify(recibo)); } catch (e) {}
  return lista;
}
function leiIdentidadesRecibo() {
  try { const r = JSON.parse(localStorage.getItem(LEI_IDENT_RECIBO) || "[]"); return Array.isArray(r) ? r : []; } catch (e) { return []; }
}
function leiIdentidadesDesfazer() {
  const recibo = leiIdentidadesRecibo();
  let n = 0;
  recibo.forEach((x) => { if (leiDe(x.id)) { leiGuardar({ id: x.id, especie: x.de.especie, numero: x.de.numero, ano: x.de.ano }); n++; } });
  try { localStorage.removeItem(LEI_IDENT_RECIBO); } catch (e) {}
  return n;
}

function leiApagar(id) {
  const tudo = leisLerTudo();
  if (!tudo[String(id)]) return false;
  const nome = tudo[String(id)].nome;
  delete tudo[String(id)];
  if (!leisGravarTudo(tudo)) return false;
  /* os tópicos que apontavam para ela param de apontar */
  leiSoltarPonteiros(String(id), "");
  try { reg("LEI", "lei removida da biblioteca", nome || id); } catch (e) {}
  return true;
}

/* ---- o vínculo com os tópicos (é aqui que a lei deixa de ser cópia) ---- */

function leiLigar(id, chaveTopico) {
  const r = leiDe(id);
  if (!r || !chaveTopico) return false;
  const ch = String(chaveTopico);
  if (r.topicos.indexOf(ch) >= 0) return true;
  leiGuardar({ id, topicos: r.topicos.concat([ch]) });
  try { reg("LEI", "lei ligada a tópico", (r.nome || id) + " · " + ch); } catch (e) {}
  return true;
}

function leiDesligar(id, chaveTopico) {
  const r = leiDe(id);
  if (!r) return false;
  const ch = String(chaveTopico);
  leiGuardar({ id, topicos: r.topicos.filter((x) => x !== ch) });
  return true;
}

/* Quando uma lei sai de UM tópico, e ela era a PREFERIDA dele (matResumos[chave].leiId),
 * outra lei ligada ao mesmo tópico assume o lugar sozinha — sem isso, leiDoTopicoAtual
 * continuaria devolvendo a lei que acabou de sair, como se nada tivesse mudado. Função
 * PURA (não desliga nada, não grava nada): só diz o que VAI acontecer, para quem chama
 * avisar a pessoa ANTES de fazer, com o nome de quem assume — não depois, como um fato
 * consumado. */
function leiConsequenciaDesligar(l, chave) {
  const restantes = leisDoTopico(chave).filter((x) => x.id !== l.id);
  /* a chave pode vir escrita com um acento de diferença do que ficou gravado (o mesmo
   * motivo de leisDoTopico tolerar isso) — sem comparar normalizado, o "era a preferida?"
   * dava falso negativo sempre que a grafia divergisse um pouco */
  const alvo = leisChaveComparavel(chave);
  let eraPreferida = false;
  if (typeof matResumos !== "undefined" && matResumos) {
    Object.keys(matResumos).forEach((k) => {
      if (leisChaveComparavel(k) === alvo && matResumos[k].leiId === l.id) eraPreferida = true;
    });
  }
  return { eraPreferida, restantes, proxima: eraPreferida ? (restantes[0] || null) : null };
}

/* tirar a lei de UM tópico: a lei continua na biblioteca e nos outros que a usam. Se ela
 * era a preferida deste tópico, a próxima da fila assume o ponteiro (matResumos[chave].leiId)
 * — sem isso, o tópico continuaria "preferindo" uma lei que não está mais ligada a ele.
 * Quem chama deve ter usado leiConsequenciaDesligar ANTES desta, para avisar a pessoa do
 * que vai acontecer (o "continua isso, ou some" de leiDesligarTopico não é escolha da
 * pessoa — é só a mecânica; o AVISO é responsabilidade de quem pergunta). */
function leiDesligarTopico(l, chave) {
  const cons = leiConsequenciaDesligar(l, chave);
  leiDesligar(l.id, chave);
  if (cons.eraPreferida && typeof matResumos !== "undefined" && matResumos) {
    const alvo = leisChaveComparavel(chave);
    Object.keys(matResumos).forEach((k) => {
      if (leisChaveComparavel(k) === alvo && matResumos[k].leiId === l.id) {
        matResumos[k].leiId = cons.proxima ? cons.proxima.id : "";
      }
    });
    try { matSalvar(); } catch (e) {}
  }
  return cons;
}

/* As leis de um tópico. Tolera as variações de acento e espaço da chave
 * pelo mesmo motivo de matChaveViva: um acento de diferença entre o que
 * o edital escreveu e o que ficou gravado abriria duas gavetas. */
function leisDoTopico(chave) {
  const alvo = leisChaveComparavel(chave);
  if (!alvo) return [];
  return leisLista().filter((l) =>
    (l.topicos || []).some((c) => leisChaveComparavel(c) === alvo));
}

function leisChaveComparavel(c) {
  return String(c || "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
}

/* ---- onde parei ---- */

/* Marcador por ARTIGO, não por rolagem. Posição de rolagem morre quando
 * se aumenta a fonte, quando se abre no celular, quando se cola mais um
 * capítulo no começo. "Parei no art. 35" sobrevive a tudo isso, e ainda
 * é dizível em voz alta. */
function leiParar(id, numArtigo, indice) {
  const r = leiDe(id);
  if (!r) return false;
  const num = leiNumNormal(numArtigo);
  /* O NÚMERO NÃO É CHAVE ÚNICA (a CF repete quase todos entre o corpo e o ADCT): o marcador guarda
   * também a POSIÇÃO do artigo na lista. Sem ela, marcar o art. 5º do ADCT marcava o do corpo. */
  leiGuardar({ id, parei: num, pareiIndice: (num && Number.isInteger(indice) && indice >= 0) ? indice : -1,
    pareiEm: new Date().toISOString() });
  try {
    reg("LEI", "marcador movido", (r.nome || id) + " · art. " + numArtigo);
  } catch (e) {}
  return true;
}

/* A POSIÇÃO do artigo marcado na lista de artigos. Vale a posição guardada quando ela ainda aponta
 * para um artigo com o mesmo número; senão (marcador antigo, sem posição, ou texto que mudou) vale a
 * PRIMEIRA ocorrência do número — o que sempre valeu. -1 se não há marcador ou o artigo não existe. */
function leiIndiceDoMarcador(r, arts) {
  if (!r || !r.parei || !arts || !arts.length) return -1;
  const i = Number.isInteger(r.pareiIndice) ? r.pareiIndice : -1;
  if (i >= 0 && arts[i] && arts[i].num === r.parei) return i;
  return arts.findIndex((a) => a.num === r.parei);
}

/* Quanto da lei já foi lido, medido em artigos até o marcador. É a
 * resposta honesta para "estou onde?" — 40 de 115 é uma frase que
 * significa alguma coisa; "li" e "não li" não são. */
function leiProgresso(id) {
  const r = leiDe(id);
  if (!r) return null;
  const arts = leiArtigosEfetivos(r);
  if (!arts.length) return { total: 0, lidos: 0, pct: 0, artigo: "" };
  const i = leiIndiceDoMarcador(r, arts);
  /* O QUE CONSTA COMO REVOGADO OU VETADO NÃO É ESTUDADO: não entra no total, não conta como lido e o "próximo"
   * pula por cima. (Antes um artigo revogado era o "continuar no art. X".) */
  const vivos = arts.filter((a) => !leiArtigoRevogado(a));
  const lidos = i < 0 ? 0 : arts.slice(0, i + 1).filter((a) => !leiArtigoRevogado(a)).length;
  return {
    total: vivos.length,
    revogados: arts.length - vivos.length,
    lidos,
    pct: vivos.length ? Math.round((lidos / vivos.length) * 100) : 0,
    artigo: r.parei || "",
    indice: i,
    /* proximo VEM DE UMA POSIÇÃO (arts[lidos]), não de uma busca por
     * número — por isso carrega o próprio índice sem ambiguidade
     * nenhuma, mesmo quando o número dele se repete mais à frente no
     * documento (o corpo da Constituição e o ADCT, por exemplo). Ver o
     * uso em leiPintarOnde. */
    proximo: (arts.slice(i + 1).filter((a) => !leiArtigoRevogado(a))[0] || null),
  };
}

/* ---- blocos lidos ---- */

function leiBlocoLido(id, nomeBloco, sim) {
  const r = leiDe(id);
  if (!r) return false;
  const b = Object.assign({}, r.blocos || {});
  if (sim === false) delete b[nomeBloco];
  else b[nomeBloco] = leisHojeISO();
  leiGuardar({ id, blocos: b });
  return true;
}

function leiBlocosLidos(id) {
  const r = leiDe(id);
  return r ? Object.keys(r.blocos || {}).length : 0;
}

/* ---------------------------------------------------------------------
 * PARTE 3 — MIGRAÇÃO
 *
 * Há leis já coladas na caixa antiga, uma por tópico. Elas não podem
 * simplesmente deixar de aparecer — isso é perda de dado com cara de
 * "atualização". A migração lê cada leiTexto, identifica a lei pelo
 * cabeçalho e junta as cópias iguais num registro só, mantendo o texto
 * antigo onde estava. Nada é apagado: se a migração errar, o original
 * continua no resumo.
 * ------------------------------------------------------------------ */

function leisMigrarDe(resumos, gravar) {
  const res = resumos || (typeof matResumos !== "undefined" ? matResumos : {});
  const criadas = [];
  Object.keys(res || {}).forEach((chave) => {
    const r = res[chave] || {};
    const txt = String(r.leiTexto || "").trim();
    if (!txt) return;
    const ident = leiIdentificar(txt);
    const nome = ident ? ident.nome
      : ((r.disciplina || "") + " — " + (r.topico || chave));
    const id = leiId(nome);
    const ja = leiDe(id);
    /* Texto MAIOR ganha: duas cópias do mesmo diploma quase sempre são
     * a mesma lei colada pela metade num tópico e inteira no outro.
     * Ficar com a menor perderia artigos em silêncio. */
    const texto = ja && String(ja.texto || "").length >= txt.length ? ja.texto : txt;
    const novo = leiGuardar(Object.assign({
      id, nome, texto,
      topicos: ((ja && ja.topicos) || []).concat([chave]),
      migradaDe: (ja && ja.migradaDe ? ja.migradaDe : []).concat([chave]),
    }, ident ? { especie: ident.especie, numero: ident.numero, ano: ident.ano } : {}),
    gravar);
    if (novo && !ja) criadas.push(novo);
  });
  if (criadas.length) {
    try {
      reg("LEI", "biblioteca de leis criada a partir dos tópicos",
          criadas.map((c) => c.nome).join(", "));
    } catch (e) {}
  }
  return criadas;
}

/* =====================================================================
 * A LEI EXISTE UMA VEZ SÓ — identidade, mesclagem e ponteiros
 *
 * O DEFEITO QUE MOTIVOU ISTO. Colar a Lei 4.320 num segundo tópico caía no
 * MESMO registro (o id nasce do nome) e o leiGuardar da criação SUBSTITUÍA o
 * texto e a lista de tópicos: o primeiro tópico perdia o vínculo e o texto
 * antigo era trocado por baixo, sem aviso. Fonte única não é só "um
 * registro": é nunca deixar duas coisas escreverem nele sem a pessoa saber.
 *
 * A IDENTIDADE de uma lei é espécie + número + ano (+ cidade/órgão quando se
 * sabe): "Lei Complementar 15/2009" de Caruaru não é a de outro município.
 * Sem número (a Constituição, um texto sem cabeçalho), vale o nome.
 * ===================================================================== */
function leiNumeroNorm(n) {
  return String(n == null ? "" : n).replace(/[.\s]/g, "").replace(/^0+(?=\d)/, "");
}

function leiEspecieNorm(e) {
  const k = leiTxtChave(e);
  if (!k) return "";
  if (/complementar|^lc$/.test(k)) return "lc";
  if (/decreto.?lei/.test(k)) return "decreto-lei";
  if (/decreto/.test(k)) return "decreto";
  if (/emenda|^ec$/.test(k)) return "ec";
  if (/medida/.test(k)) return "mp";
  if (/constitui/.test(k)) return "cf";
  if (/^lei/.test(k)) return "lei";
  return k;
}

/* A cidade ou o órgão, lido do cabeçalho ("Prefeitura de Caruaru",
 * "Município de Caruaru", "Estado de Pernambuco"). Só uma SUGESTÃO: a pessoa
 * corrige na procedência. Vazio quando não há certeza. */
function leiEnteDoTexto(texto) {
  const linhas = String(texto || "").split("\n").slice(0, 40).join("\n");
  const m = linhas.match(/(?:prefeitura|munic[ií]pio|c[âa]mara\s+municipal|estado|governo)\s+d[eoa]s?\s+([A-ZÀ-Ú][A-Za-zÀ-ú]+(?:\s+d[aeo]s?\s+[A-ZÀ-Ú][A-Za-zÀ-ú]+){0,2})/i);
  if (!m) return "";
  const nome = m[1].trim();
  /* "Prefeitura de Caruaru" e nada mais — ignora o que vier depois de pontuação */
  return nome.length >= 3 && nome.length <= 40 ? nome : "";
}

/* =====================================================================
 * (19.285.0) ONDE VALE ESTA LEI: esfera (federal, estadual, municipal), estado (UF), cidade e órgão
 *
 * O campo antigo "Cidade ou órgão" (`ente`) era um texto solto: "Caruaru", "CARUARU", "Estado de Alagoas". Duas leis
 * nº 5.900 (uma de Alagoas, outra de Pernambuco) só se distinguiam se a pessoa escrevesse igual nas duas. Agora o lugar
 * tem partes, o app as acha sozinho (endereço da fonte, nome, cabeçalho do texto, campo antigo) e `ente` continua
 * existindo como o nome do lugar (a cidade ou o estado), para quem ainda o lê.
 * ===================================================================== */
const LEI_ESFERAS = ["federal", "estadual", "municipal"];
const LEI_UFS = { AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal",
  ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão", MT: "Mato Grosso", MS: "Mato Grosso do Sul", MG: "Minas Gerais",
  PA: "Pará", PB: "Paraíba", PR: "Paraná", PE: "Pernambuco", PI: "Piauí", RJ: "Rio de Janeiro", RN: "Rio Grande do Norte",
  RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima", SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins" };
/* "AL", "Alagoas", "ALAGOAS", "Estado de Alagoas", "Governo do Estado de Alagoas" → "AL" */
function leiUfDe(s) {
  const x = String(s == null ? "" : s).trim();
  if (/^[A-Za-z]{2}$/.test(x)) return LEI_UFS[x.toUpperCase()] ? x.toUpperCase() : "";
  const k = leiTxtChave(x).replace(/^(?:governo\s+d[oa]\s+)?(?:estado\s+d[eoa]s?\s+)/, "").trim();
  if (!k) return "";
  for (const uf in LEI_UFS) if (leiTxtChave(LEI_UFS[uf]) === k) return uf;
  return "";
}
/* "CARUARU" / "caruaru" → "Caruaru"; "SÃO JOSÉ DO EGITO" → "São José do Egito" */
function leiNomeProprio(s) {
  return String(s || "").trim().split(/\s+/).filter(Boolean)
    .map((w, i) => (i && /^(d[aeo]s?|e)$/i.test(w) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())).join(" ");
}
/* a cidade, nas leis municipais: "Município de Caruaru", "PREFEITURA MUNICIPAL DE CARUARU", "Câmara Municipal de …" no começo */
function leiMunicipioDoTexto(txt) {
  const cab = String(txt || "").slice(0, 4000);
  const re = /(?:Munic[íi]pio|Prefeitura(?:[ \t]+Municipal)?|C[âa]mara[ \t]+Municipal)[ \t]+d[eoa][ \t]+([^\n,.;:()–—\/-]{2,60})/gi;
  let m;
  while ((m = re.exec(cab))) {
    const pal = [];
    for (const w of m[1].trim().split(/[ \t]+/)) {
      /* para no que não é mais o nome: endereço ("Praça", "Rua"), sigla do estado ("PE"), palavra minúscula que não liga nome */
      if (/^(lei|leis|decreto|estado|gabinete|prefeitura|c[aâ]mara|secretaria|n[ºo°]|que|e|no|na|faz|fa[çc]o|sanciono|pra[çc]a|rua|av|avenida|rodovia|travessa|largo|cnpj|cep|fone|tel|telefone|bairro|centro|s\/n[°º]?)$/i.test(w)
        || (/^[A-Z]{2}$/.test(w) && LEI_UFS[w]) || (/^[a-zà-ú]/.test(w) && !/^d[aeo]s?$/.test(w)) || pal.length >= 4) break;
      pal.push(w);
    }
    /* "de" solto no fim ("Município de Caruaru de" nunca é nome) */
    while (pal.length && /^d[aeo]s?$/i.test(pal[pal.length - 1])) pal.pop();
    if (pal.length && /^[A-ZÀ-Ú]/.test(pal[0])) return leiNomeProprio(pal.join(" "));
  }
  return "";
}
/* o estado no texto: "Estado de Pernambuco", "Governador do Estado de Alagoas", "Assembleia Legislativa do Estado de …".
 * "Estado de Defesa" / "Estado de Sítio" (CF) não são estado nenhum: só vale o nome de uma UF */
function leiUfDoTexto(txt, solto) {
  const cab = String(txt || "").slice(0, 4000);
  const re = /Estado[ \t]+d[eoa]s?[ \t]+([A-ZÀ-Úa-zà-ú]+(?:[ \t]+[A-ZÀ-Úa-zà-ú]+){0,3})/gi;
  let m;
  while ((m = re.exec(cab))) {
    const w = m[1].split(/[ \t]+/);
    for (let n = w.length; n >= 1; n--) { const uf = leiUfDe(w.slice(0, n).join(" ")); if (uf) return uf; }
  }
  /* "ALAGOAS" sozinho no cabeçalho: só quando o nome já disse que é estadual (senão "Pará" no meio de um texto federal
   * viraria estado) — o nome mais comprido primeiro ("Mato Grosso do Sul" antes de "Mato Grosso") */
  if (solto) return leiUfPeloNome(cab);
  return "";
}
/* (19.286.0) o nome de um estado escrito no texto, COM O ACENTO: "Pará"/"PARÁ" é o estado, "para" é a preposição (e "Piauí",
 * "Goiás", "Amapá"…); o nome mais comprido primeiro ("Mato Grosso do Sul" antes de "Mato Grosso") */
function leiUfPeloNome(txt) {
  const s = String(txt || "");
  if (!s) return "";
  const ufs = Object.keys(LEI_UFS).sort((a, b) => LEI_UFS[b].length - LEI_UFS[a].length);
  for (const uf of ufs) {
    const nm = LEI_UFS[uf].replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
    if (new RegExp("(^|[^A-Za-zÀ-ÿ])" + nm + "($|[^A-Za-zÀ-ÿ])", "i").test(s)) return uf;
  }
  return "";
}
const LEI_HOST_FEDERAL = /(^|\.)(planalto\.gov\.br|senado\.leg\.br|senado\.gov\.br|camara\.leg\.br|camara\.gov\.br|in\.gov\.br|cgibs\.gov\.br|receita\.fazenda\.gov\.br|lexml\.gov\.br|stf\.jus\.br)$/;
/* o primeiro pedaço do endereço que NÃO é cidade ("sefaz.al.gov.br" é do estado; "caruaru.pe.gov.br" é da cidade) */
const LEI_HOST_GENERICO = /^(www|sapl|sefaz|portal|portais|legislacao|leis|legis|transparencia|al|ale|alepe|assembleia|gabinete|diario|doe|dom|imprensaoficial|servicos|governo|gov|sistemas|pge|tce|tj|casacivil|cm|camara|prefeitura|consulta|normas|sistema|app|web)$/;
/* o lugar da lei, achado pelo que ela já tem: { esfera, uf, municipio, orgao, por: { tipo: "fonte"|"nome"|"cab"|"ente", x } }.
 * Só lê: quem grava é leisMigrarLugar / leiGuardar / a janela "De onde veio esta lei". */
function leiLugarDetectar(l) {
  const out = { esfera: "", uf: "", municipio: "", orgao: "", por: null };
  if (!l) return out;
  const nome = String(l.nome || ""), cab = String(l.texto || "").slice(0, 4000);
  const host = String((String(l.fonte || "").match(/^\s*(?:https?:\/\/)?([^\/\s?#:]+)/i) || [])[1] || "").toLowerCase();
  const ente = String(l.ente || "").trim();
  out.orgao = String(l.orgao || "") || leiOrgaoDoNome(nome) || (/(^|\.)cgibs\.gov\.br$/.test(host) ? "CGIBS" : "");
  const por = (tipo, x) => { if (!out.por) out.por = { tipo, x: String(x || "").replace(/\s+/g, " ").trim().slice(0, 80) }; };
  /* 1. O NOME diz ("Lei Estadual", "Código Tributário Municipal", "Constituição Federal") */
  let mN;
  if ((mN = nome.match(/constitui[çc][ãa]o\s+(?:do\s+)?estad\w*(?:\s+d[eoa]s?\s+[^\d/,–-]+)?/i))) { out.esfera = "estadual"; por("nome", mN[0]); }
  else if ((mN = nome.match(/\bestadua(?:l|is)\b/i))) { out.esfera = "estadual"; por("nome", mN[0]); }
  else if ((mN = nome.match(/\bmunicipa(?:l|is)\b|\bLei\s+Org[âa]nica\s+(?:do\s+)?Munic/i))) { out.esfera = "municipal"; por("nome", mN[0]); }
  else if ((mN = nome.match(/constitui[çc][ãa]o\s+(?:federal|da\s+rep[úu]blica)|emenda\s+constitucional|\bADCT\b|\bCF\b|\bEC\s*\d/i))) { out.esfera = "federal"; por("nome", mN[0]); }
  /* 2. O ENDEREÇO DA FONTE (planalto.gov.br; sapl.caruaru.pe.leg.br; sefaz.al.gov.br) */
  const mH = host.match(/(?:^|\.)([a-z0-9-]+)\.([a-z]{2})\.(?:gov|leg)\.br$/);
  const ufHost = mH && LEI_UFS[mH[2].toUpperCase()] ? mH[2].toUpperCase() : "";
  const cidHost = ufHost && !LEI_HOST_GENERICO.test(mH[1]) ? mH[1] : "";
  if (!out.esfera && host) {
    if (LEI_HOST_FEDERAL.test(host) || host === "www.gov.br" || host === "gov.br") { out.esfera = "federal"; por("fonte", host); }
    else if (ufHost) { out.esfera = cidHost || /^(sapl|cm|camara|prefeitura)\./.test(host) ? "municipal" : "estadual"; por("fonte", host); }
  }
  /* 3. O CABEÇALHO do texto */
  const fedForte = cab.match(/Presid[êe]ncia\s+da\s+Rep[úu]blica|PRESIDENTE\s+DA\s+REP[ÚU]BLICA|Presidente\s+da\s+Rep[úu]blica|Mesas\s+da\s+C[âa]mara\s+dos\s+Deputados/);
  const mun = leiMunicipioDoTexto(cab);
  const fedFraco = cab.match(/Congresso\s+Nacional|Senado\s+Federal/i);
  if (!out.esfera) {
    if (fedForte) { out.esfera = "federal"; por("cab", fedForte[0]); }
    else if (mun) { out.esfera = "municipal"; por("cab", mun); }
    else { const uf = leiUfDoTexto(cab, false); if (uf) { out.esfera = "estadual"; out.uf = uf; por("cab", LEI_UFS[uf]); } else if (fedFraco) { out.esfera = "federal"; por("cab", fedFraco[0]); } }
  }
  /* 4. O CAMPO ANTIGO ("Caruaru", "Estado de Alagoas") */
  const ufEnte = leiUfDe(ente);
  if (!out.esfera && ente) { out.esfera = ufEnte ? "estadual" : "municipal"; por("ente", ente); }
  /* AS PARTES que faltam: o estado e a cidade */
  if (out.esfera === "estadual") out.uf = out.uf || ufEnte || ufHost || leiUfDoTexto(cab, true) || leiUfDoTexto(nome, true);
  if (out.esfera === "municipal") {
    /* o campo que a pessoa (ou a colagem) já preencheu vence o que o app leu */
    out.municipio = (ente && !ufEnte ? leiNomeProprio(ente) : "") || mun || (cidHost ? leiNomeProprio(cidHost.replace(/-/g, " ")) : "");
    out.uf = ufHost || leiUfDoTexto(cab, false) || "";
  }
  if (out.esfera === "federal") { out.uf = ""; out.municipio = ""; }
  return out;
}
/* o lugar GUARDADO (ou, numa lei de antes, o que o campo antigo diz) — barato: não lê o texto */
function leiLugarDe(l) {
  if (l && LEI_ESFERAS.indexOf(l.esfera) >= 0) return { esfera: l.esfera, uf: l.uf || "", municipio: l.municipio || "", orgao: l.orgao || "", salvo: true };
  const ente = String((l && l.ente) || "").trim();
  if (!ente) return { esfera: "", uf: "", municipio: "", orgao: (l && l.orgao) || "", salvo: false };
  const uf = leiUfDe(ente);
  return uf ? { esfera: "estadual", uf, municipio: "", orgao: (l && l.orgao) || "", salvo: false }
    : { esfera: "municipal", uf: "", municipio: leiNomeProprio(ente), orgao: (l && l.orgao) || "", salvo: false };
}
/* o nome do lugar (o que `ente` guarda): a cidade ou o estado; a federal não tem */
function leiEnteDoLugar(g) {
  if (!g) return "";
  if (g.esfera === "municipal") return g.municipio || "";
  if (g.esfera === "estadual") return LEI_UFS[g.uf] || "";
  return "";
}
/* "Federal · CGIBS", "Alagoas" (curto: "AL"), "Caruaru/PE" */
function leiLugarRotulo(g, curto) {
  if (!g || !g.esfera) return "";
  const tt = (k, d) => (typeof t === "function" ? t(k) : d);
  let s = "";
  if (g.esfera === "federal") s = tt("lei_lugar_federal", "Federal");
  else if (g.esfera === "estadual") s = g.uf ? (curto ? g.uf : LEI_UFS[g.uf]) : tt("lei_lugar_estadual", "Estadual");
  else s = (g.municipio || tt("lei_lugar_municipal", "Municipal")) + (g.uf ? "/" + g.uf : "");
  return s + (g.orgao ? " · " + g.orgao : "");
}
/* a chave do filtro da biblioteca: "fed", "uf:AL", "mun:caruaru/PE" ("" = lugar não informado) */
function leiLugarChave(g) {
  if (!g || !g.esfera) return "";
  if (g.esfera === "federal") return "fed";
  if (g.esfera === "estadual") return "uf:" + (g.uf || "?");
  return "mun:" + leiTxtChave(g.municipio || "?") + "/" + (g.uf || "");
}
/* o lugar na IDENTIDADE da lei: a cidade ou o estado, escrito do mesmo jeito ("CARUARU" = "Caruaru"; "Estado de Alagoas"
 * = "Alagoas"). A federal não tem — e quem não informou também não (e casa com qualquer uma, como antes) */
function leiEnteNorm(x) {
  const g = leiLugarDe(x);
  return leiTxtChave(leiEnteDoLugar(g));
}

/* =====================================================================
 * (19.286.0) A CITAÇÃO E O LUGAR: duas leis de mesmo número na biblioteca
 *
 * "Lei nº 5.900/1996" com a de Alagoas e a de Pernambuco guardadas era dúvida: a citação não abria nenhuma e o app
 * perguntava. Agora o app desempata, nesta ordem, pelo que a própria citação diz ("estadual", "de Alagoas", "/AL"),
 * pelo ano e pelo LUGAR DO EDITAL que está aberto ("SEFAZ Alagoas" → Alagoas; "ISS Caruaru" → Caruaru/PE; "Receita
 * Federal" → federal). Se ainda sobrar mais de uma, continua sendo dúvida — abrir a errada em silêncio é pior. E quem
 * mostra a lei diz POR QUE foi esta (leiCasarRotuloDetalhe).
 * ===================================================================== */
const LEI_ED_FEDERAL = /\b(?:federal|federais|uni[ãa]o|TRF\s*\d?|STF|STJ|TST|TSE|TCU|AGU|PGFN|PRF|INSS|CGU|BACEN|Banco\s+Central|MPU|DPU|Pol[íi]cia\s+Federal)\b/i;
/* o lugar de um edital, pelo nome: a cidade (das que a biblioteca conhece), a sigla do estado ("TCE-PE", "TJ PB"),
 * o nome do estado ("SEFAZ Alagoas") ou um órgão federal ("Receita Federal") */
function leiLugarDoEdital(nome, lista) {
  const s = String(nome || "");
  const out = { esfera: "", uf: "", municipio: "", por: "" };
  if (!s.trim()) return out;
  const k = " " + leiTxtChave(s).replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ") + " ";
  const vistas = new Set();
  for (const l of (lista || [])) {
    const g = leiLugarDe(l);
    const c = g.esfera === "municipal" ? leiTxtChave(g.municipio).replace(/[^a-z0-9]+/g, " ").trim() : "";
    if (!c || vistas.has(c)) continue;
    vistas.add(c);
    if (k.indexOf(" " + c + " ") >= 0) return { esfera: "municipal", uf: g.uf || "", municipio: g.municipio, por: g.municipio };
  }
  for (const w of s.split(/[^A-Za-zÀ-ÿ]+/)) if (/^[A-Z]{2}$/.test(w) && LEI_UFS[w]) return { esfera: "estadual", uf: w, municipio: "", por: w };
  const uf = leiUfPeloNome(s);
  if (uf) return { esfera: "estadual", uf, municipio: "", por: LEI_UFS[uf] };
  const mf = s.match(LEI_ED_FEDERAL);
  if (mf) return { esfera: "federal", uf: "", municipio: "", por: mf[0] };
  return out;
}
/* o lugar do edital aberto (ou do último aberto) — guardado enquanto o edital e a biblioteca não mudam */
let leiCtxMemo = { k: null, v: null };
function leiLugarDoContexto(lista) {
  let ed = null;
  try {
    const id = (typeof editalAtual !== "undefined" && editalAtual) || localStorage.getItem("eac_edital_atual") || "";
    const eds = typeof editais !== "undefined" && Array.isArray(editais) ? editais : [];
    ed = id ? eds.find((e) => e && String(e.id) === String(id)) || null : null;
  } catch (e) { ed = null; }
  if (!ed || !ed.nome) return null;
  const ls = lista || (typeof leisLista === "function" ? leisLista() : []);
  const k = ed.id + "|" + ed.nome + "|" + ls.length;
  if (leiCtxMemo.k === k) return leiCtxMemo.v;
  const g = leiLugarDoEdital(ed.nome, ls);
  const v = g.esfera ? Object.assign({ edital: ed.nome }, g) : null;
  leiCtxMemo = { k, v };
  return v;
}
/* entre as candidatas (2 ou mais), a ÚNICA que o rótulo, o ano ou o edital apontam: { lei, motivo, x, n } ou null */
function leiDesempatar(cand, rotulo, ctx) {
  if (!cand || cand.length < 2) return null;
  const r = String(rotulo || "");
  const rk = " " + leiTxtChave(r).replace(/[^a-z0-9]+/g, " ") + " ";
  const n = cand.length;
  let pool = cand.map((l) => ({ l, g: leiLugarDe(l) }));
  const um = (arr, motivo, x) => (arr.length === 1 ? { lei: arr[0].l, motivo, x: String(x || ""), n } : null);
  const estreitar = (f, motivo, x) => { if (!f.length || f.length === pool.length) return null; const d = um(f, motivo, x); pool = f; return d; };
  let d = null;
  /* 1. O QUE A CITAÇÃO DIZ: "Lei Estadual", "Lei Municipal", "de Alagoas", "/AL", "de Caruaru" */
  const esf = /\sestadua(?:l|is)\s/.test(rk) ? "estadual" : /\smunicipa(?:l|is)\s/.test(rk) ? "municipal" : (/\sfedera(?:l|is)\s/.test(rk) && !/constitui/.test(rk) ? "federal" : "");
  if (esf && (d = estreitar(pool.filter((x) => x.g.esfera === esf), "rotulo", esf))) return d;
  const ufR = (r.match(/[/\s-]([A-Z]{2})\b/) && LEI_UFS[r.match(/[/\s-]([A-Z]{2})\b/)[1]] ? r.match(/[/\s-]([A-Z]{2})\b/)[1] : "") || leiUfPeloNome(r);
  if (ufR && (d = estreitar(pool.filter((x) => x.g.uf === ufR), "rotulo", LEI_UFS[ufR]))) return d;
  const cid = pool.filter((x) => x.g.municipio && rk.indexOf(" " + leiTxtChave(x.g.municipio).replace(/[^a-z0-9]+/g, " ").trim() + " ") >= 0);
  if (cid.length && (d = estreitar(cid, "rotulo", cid[0].g.municipio))) return d;
  /* 2. O ANO: "Lei 5.900/1996", "Lei nº 5.900, de 1996" */
  const ano = (r.match(/(?:\/|,?\s+de\s+(?:\d{1,2}\s+de\s+\S+\s+de\s+)?)((?:18|19|20)\d{2})\b/) || [])[1];
  if (ano && (d = estreitar(pool.filter((x) => String(x.l.ano || "") === ano), "ano", ano))) return d;
  /* 3. O LUGAR DO EDITAL: a lei da cidade dele, a do estado dele; e, se as outras são de OUTRO lugar, a federal */
  if (ctx && ctx.esfera) {
    const cidCtx = leiTxtChave(ctx.municipio || "");
    if (cidCtx && (d = um(pool.filter((x) => x.g.esfera === "municipal" && leiTxtChave(x.g.municipio) === cidCtx), "edital", ctx.edital))) return d;
    if (ctx.uf && (d = um(pool.filter((x) => x.g.esfera === "estadual" && x.g.uf === ctx.uf), "edital", ctx.edital))) return d;
    const fed = pool.filter((x) => x.g.esfera === "federal");
    const outros = pool.filter((x) => x.g.esfera !== "federal");
    const deOutroLugar = outros.every((x) => x.g.esfera && !(ctx.uf && x.g.uf === ctx.uf) && !(cidCtx && leiTxtChave(x.g.municipio) === cidCtx));
    if (fed.length === 1 && outros.length && deOutroLugar) return { lei: fed[0].l, motivo: "edital_fed", x: String(ctx.edital || ""), n };
  }
  return null;
}
/* como leiCasarRotulo, e diz se houve desempate: { lei, desempate: { motivo, x, n } | null } */
const leiDesempatesVistos = new Set();
function leiCasarRotuloDetalhe(rotulo, lista) {
  const ls = lista || leisLista();
  const cand = leiCandidatosDoRotulo(rotulo, ls);
  if (cand.length === 1) return { lei: cand[0], desempate: null };
  if (cand.length < 2) return { lei: null, desempate: null };
  let ctx = null;
  try { ctx = leiLugarDoContexto(); } catch (e) { ctx = null; }
  const d = leiDesempatar(cand, rotulo, ctx);
  if (!d) return { lei: null, desempate: null };
  /* o registro, uma vez por citação, lei e edital: quem reclamar de "abriu a lei errada" acha o porquê */
  const chave = rotulo + "|" + d.lei.id + "|" + d.motivo + "|" + d.x;
  if (!leiDesempatesVistos.has(chave)) {
    leiDesempatesVistos.add(chave);
    try { if (typeof reg === "function") reg("LEI", "citação com duas leis de mesmo número: desempatada", "«" + rotulo + "» → " + d.lei.nome + " (" + d.motivo + (d.x ? ": " + d.x : "") + ") · candidatas: " + cand.map((l) => l.nome + " [" + (leiLugarRotulo(leiLugarDe(l)) || "sem lugar") + "]").join(" | ")); } catch (e) {}
  }
  return { lei: d.lei, desempate: { motivo: d.motivo, x: d.x, n: d.n } };
}

/* as leis guardadas antes da 19.285.0 ganham o lugar achado (só as que ainda não têm; grava só se achou algo) */
function leisMigrarLugar() {
  let n = 0, gravar = false;
  const det = [];
  try {
    const tudo = leisLerTudo();
    Object.keys(tudo).forEach((id) => {
      const l = tudo[id];
      /* só quem nunca teve o campo: "" é "a pessoa tirou o lugar" e fica assim */
      if (!l || l.esfera !== undefined) return;
      const g = leiLugarDetectar(l);
      if (!g.esfera) return;
      const campos = { esfera: g.esfera, uf: g.uf, municipio: g.municipio, orgao: g.orgao || "" };
      if (!String(l.ente || "").trim() && leiEnteDoLugar(g)) campos.ente = leiEnteDoLugar(g);
      tudo[id] = Object.assign({}, l, campos);
      gravar = true; n++;
      det.push((l.nome || id) + ": " + leiLugarRotulo(g) + " (" + (g.por ? g.por.tipo + " «" + g.por.x + "»" : "?") + ")");
    });
    if (gravar && !leisGravarTudo(tudo)) return -1;
  } catch (e) {
    try { if (typeof reg === "function") reg("ERRO", "lugar das leis: o conserto falhou", String((e && e.message) || e)); } catch (e2) {}
    return -1;
  }
  if (n) {
    try { if (typeof reg === "function") reg("LEI", "onde vale cada lei: achado pela fonte, pelo nome ou pelo cabeçalho", n + " lei(s) · " + det.join(" | ").slice(0, 1500)); } catch (e) {}
    try { if (typeof toastMsg === "function" && typeof t === "function") toastMsg(t("lei_lugar_migrados", { n }), 7000); } catch (e) {}
  }
  return n;
}

function leiChaveIdentidade(x) {
  const num = leiNumeroNorm(x && x.numero);
  if (!num) return "";
  /* (19.285.0) o lugar normalizado: "CARUARU" e "Caruaru", "Estado de Alagoas" e "Alagoas" são o mesmo */
  return [leiEspecieNorm(x.especie), num, String((x && x.ano) || "").trim(), leiEnteNorm(x)].join("|");
}

/* São a MESMA lei? Duas leis com número igual só são a mesma se nada do que
 * se sabe delas se contradiz: espécie, ano e cidade só desempatam quando os
 * DOIS lados os têm. Sem número, o nome igual decide. */
function leiMesmaLei(a, b) {
  if (!a || !b) return false;
  const na = leiNumeroNorm(a.numero), nb = leiNumeroNorm(b.numero);
  if (na && nb) {
    if (na !== nb) return false;
    const ea = leiEspecieNorm(a.especie), eb = leiEspecieNorm(b.especie);
    if (ea && eb && ea !== eb) return false;
    if (a.ano && b.ano && String(a.ano) !== String(b.ano)) return false;
    const ta = leiEnteNorm(a), tb = leiEnteNorm(b);
    if (ta && tb && ta !== tb) return false;
    return true;
  }
  if (na || nb) return false;
  const ka = leiTxtChave(a.nome), kb = leiTxtChave(b.nome);
  return !!ka && ka === kb;
}

/* A lei da biblioteca que é a mesma de `x` — a que a pessoa disse "são
 * diferentes" não conta. */
function leiAcharIgual(x, exceto) {
  return leisLista().filter((l) => l.id !== exceto
    && !((l.distintasDe || []).indexOf(x && x.id) >= 0)
    && leiMesmaLei(l, x))[0] || null;
}

/* Um id que NÃO esteja em uso — para criar uma lei separada de propósito,
 * sem cair em cima do registro de outra. */
function leiIdLivre(nome, ente) {
  const tudo = leisLerTudo();
  const base = leiId(nome);
  if (!tudo[base]) return base;
  if (ente) {
    const c = leiId(String(nome || "") + " " + ente);
    if (!tudo[c]) return c;
  }
  for (let i = 2; i < 200; i++) {
    const c = base.slice(0, 44) + "-" + i;
    if (!tudo[c]) return c;
  }
  return base + "-" + Date.now().toString(36);
}

/* GRUPOS DE LEIS QUE PARECEM A MESMA, para a pessoa escolher qual fica. */
function leiDuplicadasNaBiblioteca() {
  const L = leisLista();
  const pai = {};
  L.forEach((l) => { pai[l.id] = l.id; });
  const raiz = (i) => (pai[i] === i ? i : (pai[i] = raiz(pai[i])));
  for (let i = 0; i < L.length; i++) {
    for (let j = i + 1; j < L.length; j++) {
      if ((L[i].distintasDe || []).indexOf(L[j].id) >= 0
          || (L[j].distintasDe || []).indexOf(L[i].id) >= 0) continue;
      if (leiMesmaLei(L[i], L[j])) pai[raiz(L[j].id)] = raiz(L[i].id);
    }
  }
  const grupos = {};
  L.forEach((l) => { (grupos[raiz(l.id)] = grupos[raiz(l.id)] || []).push(l); });
  return Object.keys(grupos).map((k) => grupos[k]).filter((g) => g.length > 1);
}

/* "São leis diferentes": cada uma lembra das outras, e o aviso some. */
function leiMarcarDistintas(ids) {
  const lista = (ids || []).filter(Boolean);
  lista.forEach((id) => {
    const l = leiDe(id);
    if (!l) return;
    const d = (l.distintasDe || []).slice();
    lista.forEach((o) => { if (o !== id && d.indexOf(o) < 0) d.push(o); });
    leiGuardar({ id, distintasDe: d });
  });
  return true;
}

/* Os ponteiros que os tópicos guardam para uma lei (matResumos[..].leiId).
 * Apagar a lei sem soltá-los deixava o tópico dizendo "tem lei" (o selo do
 * Material) sem lei nenhuma. `paraId` reaponta em vez de soltar. */
function leiSoltarPonteiros(id, paraId) {
  if (typeof matResumos === "undefined" || !matResumos) return 0;
  let n = 0;
  Object.keys(matResumos).forEach((k) => {
    const r = matResumos[k];
    if (r && r.leiId === id) { r.leiId = paraId || ""; n++; }
  });
  if (n && typeof matSalvar === "function") { try { matSalvar(); } catch (e) {} }
  return n;
}

/* MESCLAR: `idMantida` fica; as outras entram nela e somem. Nada do que a
 * pessoa fez se perde: tópicos, notas, marcas, "onde parei", alterações e
 * apelidos são UNIDOS. Onde os dois lados têm algo diferente no mesmo lugar
 * (a nota do mesmo artigo), fica a da lei mantida e a outra vem depois dela.
 * O TEXTO é o da lei mantida — a escolha de qual fica é da pessoa. */
function leiMesclar(idMantida, idsAbsorvidas) {
  const kept = leiDe(idMantida);
  const outras = (idsAbsorvidas || []).map((i) => leiDe(i)).filter((l) => l && l.id !== idMantida);
  if (!kept || !outras.length) return null;
  const r = { topicos: 0, notas: 0, marcas: 0 };
  const dados = { id: kept.id };
  const topicos = (kept.topicos || []).slice();
  const notas = Object.assign({}, kept.notasArtigos || {});
  const trechos = (kept.notasTrechos || []).slice();
  const blocos = Object.assign({}, kept.blocos || {});
  const alteracoes = Object.assign({}, kept.alteracoes || {});
  const repetidosOk = (kept.repetidosOk || []).slice();
  const anexos = (kept.anexos || []).slice();
  const siglas = leiChamadasDe(kept);
  let parei = kept.parei || "", pareiEm = kept.pareiEm || "";
  let pareiIndice = Number.isInteger(kept.pareiIndice) ? kept.pareiIndice : -1;

  outras.forEach((o) => {
    (o.topicos || []).forEach((t2) => { if (topicos.indexOf(t2) < 0) { topicos.push(t2); r.topicos++; } });
    Object.keys(o.notasArtigos || {}).forEach((n) => {
      const nova = o.notasArtigos[n];
      if (!notas[n]) { notas[n] = nova; r.notas++; }
      else if (notas[n].indexOf(nova) < 0) { notas[n] = notas[n] + "\n— " + nova; r.notas++; }
    });
    (o.notasTrechos || []).forEach((n) => {
      if (!trechos.some((x) => x.k === n.k)) { trechos.push(n); r.notas++; }
    });
    Object.keys(o.blocos || {}).forEach((b) => {
      if (!blocos[b] || String(o.blocos[b]) > String(blocos[b])) blocos[b] = o.blocos[b];
    });
    Object.keys(o.alteracoes || {}).forEach((n) => { if (!alteracoes[n]) alteracoes[n] = o.alteracoes[n]; });
    (o.repetidosOk || []).forEach((n) => { if (repetidosOk.indexOf(n) < 0) repetidosOk.push(n); });
    (o.anexos || []).forEach((a) => { if (!anexos.some((x) => x.titulo === a.titulo)) anexos.push(a); });
    leiChamadasDe(o).forEach((s) => {
      if (siglas.map((x) => leiTxtChave(x)).indexOf(leiTxtChave(s)) < 0) siglas.push(s);
    });
    if (o.parei && (!parei || String(o.pareiEm || "") > String(pareiEm))) { parei = o.parei; pareiEm = o.pareiEm || ""; pareiIndice = Number.isInteger(o.pareiIndice) ? o.pareiIndice : -1; }
    ["fonte", "consultadaEm", "versao", "especie", "numero", "ano", "ente"].forEach((c) => {
      if (!kept[c] && o[c]) dados[c] = o[c];
    });
  });
  r.marcas = 0;
  Object.assign(dados, { topicos, notasArtigos: notas, notasTrechos: trechos, blocos,
    alteracoes, repetidosOk, chamadas: siglas, parei, pareiEm, pareiIndice });
  if (anexos.length) dados.anexos = anexos;
  const nova = leiGuardar(dados);
  if (!nova) return null;
  outras.forEach((o) => {
    leiSoltarPonteiros(o.id, kept.id);
    const tudo = leisLerTudo();
    delete tudo[o.id];
    leisGravarTudo(tudo);
  });
  try { reg("LEI", "leis mescladas", kept.nome + " ← " + outras.map((o) => o.nome).join(", ")); } catch (e) {}
  return { lei: nova, resumo: r };
}

/* =====================================================================
 * LACUNA PARCIAL: ESCONDER O QUE A BANCA TROCA
 *
 * O "recitar" esconde o artigo inteiro e mostra só o número e a ementa.
 * Isso testa se você lembra que existe um art. 150, não se você sabe o
 * que ele diz — e artigo inteiro escondido é um degrau alto demais: ou
 * se recita de cor, ou se desiste e abre.
 *
 * A banca não troca o artigo: ela troca UMA palavra. "Quinze" vira
 * "trinta", "vedado" vira "permitido", "somente" some, "poderá" vira
 * "deverá". Essas são as palavras que decidem a assertiva, e são elas
 * que esta função apaga.
 *
 * O QUE ENTRA NA LISTA, e por quê:
 *   - NUMERAIS e prazos: é a troca mais comum e a mais fácil de não
 *     notar relendo.
 *   - MODAIS (poderá/deverá, é vedado/é permitido): invertem a norma
 *     inteira sem mudar mais nada na frase.
 *   - RESTRITIVAS (salvo, exceto, somente, exclusivamente): tirar uma
 *     delas transforma exceção em regra.
 *   - QUÓRUNS e frações, pelo mesmo motivo dos numerais.
 *
 * O QUE NÃO ENTRA: substantivo comum, verbo qualquer, conectivo. Apagar
 * palavra à toa transforma o exercício em adivinhação de texto, que
 * treina paciência e não a norma.
 *
 * DEVOLVE PEDAÇOS, não HTML. Quem desenha decide o que é lacuna e o que
 * é texto — misturar marcação aqui obrigaria esta função a saber da
 * tela, e ela é a única parte disto que dá para testar sozinha.
 * ===================================================================== */
const LEI_MODAIS = ["poderá", "poderão", "deverá", "deverão", "devem",
  "pode", "podem", "vedado", "vedada", "proibido", "permitido",
  "permitida", "obrigatório", "obrigatória", "facultado", "facultada"];
const LEI_RESTRITIVAS = ["salvo", "exceto", "somente", "exclusivamente",
  "apenas", "ressalvado", "ressalvada", "inclusive", "não", "nunca",
  "sempre"];

/* Numeral por extenso: "quinze dias" é tão trocável quanto "15 dias", e
 * a lei brasileira escreve os prazos das duas formas. */
const LEI_NUMEROS = ["um", "uma", "dois", "duas", "três", "quatro", "cinco",
  "seis", "sete", "oito", "nove", "dez", "onze", "doze", "quinze", "vinte",
  "trinta", "quarenta", "sessenta", "noventa", "cem", "cento", "mil",
  "metade", "terço", "quarto", "quinto", "décimo", "dobro", "triplo"];

function leiNormalPalavra(p) {
  return String(p || "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/* Só as letras e dígitos: "quinze," e "quinze" são a mesma palavra, e
 * "20%." precisa manter o % para se reconhecer como percentual. */
function leiMiolo(p) {
  return leiNormalPalavra(p).replace(/^[^\wº°%]+|[^\wº°%]+$/g, "");
}

/* =====================================================================
 * O NÚMERO DO ARTIGO NÃO É UMA LACUNA — É O ENDEREÇO
 *
 * O DEFEITO, visto na EC 132/2023: o Art. 1º saiu com CEM lacunas, e
 * as primeiras eram "1º", "43.", "4º", "2º", "50.". A regra apagava
 * qualquer coisa com dígito, e num texto de emenda quase todo dígito é
 * REFERÊNCIA: "Art. 43", "§ 2º", "inciso III", "Lei 5.172".
 *
 * Apagar referência erra duas vezes. Primeiro porque a banca não troca
 * o endereço de um artigo por outro esperando que você tenha decorado a
 * numeração de cada remissão — ela troca o PRAZO, o PERCENTUAL, o
 * QUÓRUM. Segundo porque sem os números o texto deixa de ser legível:
 * "Art. ▁▁ ... § ▁▁" não é um exercício, é um texto quebrado, e cem
 * buracos num artigo só não se responde, se abandona.
 *
 * ENTÃO O DÍGITO SÓ VIRA LACUNA QUANDO É QUANTIDADE: seguido de uma
 * unidade (dias, meses, anos, vezes), escrito como percentual, ou
 * escrito como fração. E nunca quando vem logo depois de uma palavra de
 * endereço.
 * ===================================================================== */
const LEI_ENDERECO = ["art", "arts", "artigo", "artigos", "inciso", "incisos",
  "alinea", "alineas", "item", "itens", "paragrafo", "paragrafos",
  "lei", "leis", "decreto", "emenda", "ec", "sumula", "n", "no", "nos",
  "numero", "caput", "anexo", "capitulo", "secao", "titulo", "livro"];

/* As unidades que transformam um número em prazo ou medida. */
const LEI_UNIDADES = ["dia", "dias", "mes", "meses", "ano", "anos",
  "hora", "horas", "vez", "vezes", "por"];

function leiEhEndereco(p) {
  const m = leiMiolo(p);
  return LEI_ENDERECO.indexOf(m) >= 0 || m === "§" || /^§+$/.test(String(p || ""));
}

/* A decisão precisa da VIZINHANÇA, e é por isso que ela não cabe numa
 * função que olha uma palavra sozinha: "90" depois de "prazo de" e
 * antes de "dias" é prazo; "90" depois de "Art." é endereço. Foi a
 * palavra isolada que produziu as cem lacunas. */
function leiPalavraChaveNo(palavras, i) {
  const bruto = String(palavras[i] || "");
  const limpo = leiMiolo(bruto);
  if (!limpo) return false;

  if (/\d/.test(limpo)) {
    /* percentual e fração são sempre quantidade */
    if (/%/.test(bruto) || /^\d+\/\d+$/.test(limpo)) return true;
    /* logo depois de uma palavra de endereço: é remissão */
    const antes = palavras[i - 1];
    if (antes !== undefined && leiEhEndereco(antes)) return false;
    /* "1º", "2º", "43." soltos são numeração de dispositivo */
    if (/^\d+[º°]?$/.test(limpo) || /^[ivxlcdm]+$/.test(limpo)) {
      const dep = palavras[i + 1];
      /* só conta se uma unidade vier logo depois: "90 dias" */
      return dep !== undefined && LEI_UNIDADES.indexOf(leiMiolo(dep)) >= 0;
    }
    return true;                 /* "5.172-A", valores, algo com unidade junto */
  }

  const listas = LEI_MODAIS.concat(LEI_RESTRITIVAS, LEI_NUMEROS);
  if (listas.some((x) => leiNormalPalavra(x) === limpo)) {
    /* NUMERAL POR EXTENSO também precisa de unidade, pelo mesmo motivo:
     * "um" e "uma" são artigo indefinido em nove de cada dez frases, e
     * apagá-los não testa nada. */
    if (LEI_NUMEROS.some((x) => leiNormalPalavra(x) === limpo)) {
      const dep = palavras[i + 1];
      return dep !== undefined && LEI_UNIDADES.indexOf(leiMiolo(dep)) >= 0;
    }
    return true;
  }
  return false;
}

/* Mantida para quem só quer perguntar de uma palavra solta — e para o
 * teste que confere que acento e maiúscula não decidem nada. */
function leiPalavraChave(p) {
  return leiPalavraChaveNo([p], 0);
}

/* Devolve [{txt, lacuna}] — o texto em pedaços, marcando o que sumir.
 * Preserva os espaços originais: recompondo os pedaços na ordem, sai
 * exatamente o texto de entrada. */
function leiComLacunas(texto) {
  const bruto = String(texto || "");
  if (!bruto) return [];
  const cru = bruto.split(/(\s+)/).filter((x) => x !== "");
  /* só as palavras, para a vizinhança ser contada sem os espaços no meio */
  const idx = [];
  const palavras = [];
  cru.forEach((pedaco, k) => {
    if (/^\s+$/.test(pedaco)) return;
    idx.push(k);
    palavras.push(pedaco);
  });
  const marca = {};
  palavras.forEach((_, j) => {
    if (leiPalavraChaveNo(palavras, j)) marca[idx[j]] = true;
  });
  return cru.map((pedaco, k) => ({ txt: pedaco, lacuna: !!marca[k] }));
}

/* =====================================================================
 * O PONTILHADO DAS EMENDAS ENCOLHE NA LEITURA — E SÓ NA LEITURA
 *
 * Texto de emenda constitucional vem assim, copiado do Planalto:
 *
 *   "Art. 43. ................................................
 *    .............................. § 4º Sempre que possível..."
 *
 * São marcas de "o resto do dispositivo continua como está". No papel
 * do Diário Oficial fazem sentido; na tela, ocupam linhas inteiras de
 * nada entre dois trechos que importam, e foi o que apareceu no print
 * da EC 132/2023.
 *
 * ENCOLHE, NÃO APAGA. A reticência diz que ali HAVIA texto omitido pela
 * emenda; sumindo com ela, dois dispositivos distintos passariam a
 * parecer um parágrafo contínuo — o leitor juntaria o que a norma
 * separou. Viram três pontos, marcados para a tela poder apagá-los na
 * cor.
 *
 * E NÃO TOCA NO QUE ESTÁ GUARDADO. Esta função é de EXIBIÇÃO: o texto
 * salvo continua sendo o que foi colado do tribunal, letra por letra.
 * É a mesma decisão do negrito de markdown, e o motivo é o mesmo — uma
 * coisa é mostrar bem o que está guardado; outra é guardar o que o app
 * achou mais bonito. Quem copia o artigo para fora leva o original.
 * ===================================================================== */
function leiSemPontilhado(texto) {
  return String(texto || "")
    /* CINCO OU MAIS: quatro pontos ainda podem ser uma reticência com
     * um ponto final grudado, e trocar isso mexeria em texto normativo.
     * Emenda usa dezenas de cada vez. */
    .replace(/\.{5,}/g, "…")
    /* a linha que sobrou só com a reticência não precisa de linha
     * própria: ela vira o separador, no fim da linha anterior */
    .replace(/\n[ \t]*…[ \t]*(?=\n)/g, "\n…");
}

function leiQuantasLacunas(texto) {
  return leiComLacunas(texto).filter((x) => x.lacuna).length;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    LEIS_CHAVE, LEI_ART_POR_BLOCO,
    leiNumNormal, leiNumOrdem, leiEmenta, leiArtigos, leiArtigo,
    leiArtigosEfetivos, leiArtigoAlterar, leiBlocos, leiEstruturaLei, leiCasarArtigo, leiNomeDaDivisao,
    leiMigrarBlocos, leisMigrarBlocosDe, leiDiagnosticarLei,
    leiCitacoes, leiIdentificar, leiSubstituirArtigo, leiInserirArtigo,
    leiTxtChave, leiEspecieChave, leiRotuloAntes, leiCitacoesNoTexto,
    leiConstLocal, leiConstLocalDaLei, leiRotuloEhDaLei,
    leiRotuloChave, leiCasarRotulo, leiCandidatosDoRotulo, leiApelidoChave,
    leiSiglasDoNome, leiApelidoAdicionar,
    leiDuplicados, leiSinaisDoArtigo, leiPalavrasDiferentes, leiAplicarDuplicados,
    leiSepararColagem,
    leiComLacunas, leiQuantasLacunas, leiSemPontilhado,
    leisLerTudo, leisLista, leiId, leiDe, leiGuardar, leiApagar,
    leiNotaDe, leiNotaDeEm, leiNotaGuardar, leiNotaTrechoDe, leiNotaTrechoDeEm,
    leiNotaTrechoGuardar,
    leiLigar, leiDesligar, leisDoTopico, leisChaveComparavel,
    leiParar, leiProgresso, leiIndiceDoMarcador, leiOpcDaLei, leiAjusteRecusar, leiBlocoLido, leiBlocosLidos, leisMigrarDe,
    leisHojeISO,
    leiNumeroNorm, leiEspecieNorm, leiEnteDoTexto, leiChaveIdentidade, leiMesmaLei,
    leiAcharIgual, leiIdLivre, leiDuplicadasNaBiblioteca, leiMarcarDistintas,
    leiSoltarPonteiros, leiMesclar,
    leiEstruturaArtigo, leiLerRotulo, leiRomanoValor, leiValorRomano, leiRotuloDaUnidade,
    leiContextoDeLinhas, leiLerFaixaRevogada, leiAcharUnidades, leiConsumirEndereco,
    citVinculosLer, citVinculosGravar, citChave, citLerArtigos, citVinculoSalvar, citVinculoRemover, citVinculosAplicar, leiDeduzirRotulos, citVinculosAplicarJur,
    leiDataDaLei, leiCabecalhosAlteradora, leiMarcaDoTrecho, leiLerBlocoAlterado, leiMesclarFragmento,
    leiMontarArtigo, leiLerAlteradora, leiAlteradoraCitaLei, leiDataUltimaAlteracao, leiItensDaAlteradora,
    leiRomanoDoAnexo, leiAnexosDaAlteradora, leiOrdemDeAnexo, leiAnexoDaLei, leiItensDeAnexos, leiAplicarAnexo,
  };
}
