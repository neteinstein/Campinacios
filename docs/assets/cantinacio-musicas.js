// Letras e acordes nas páginas do Cantinácio (docs/Movimento/Cantinácio/*.md).
// Em cada bloco de música faz duas coisas: põe a negrito as linhas de acordes,
// para se distinguirem da letra, e encolhe o corpo da letra o necessário para
// a música caber sempre na largura do ecrã, sem se ter de arrastar para o
// lado. As músicas estão escritas em blocos ```text, com as linhas de acordes
// intercaladas com as da letra; os acordes conhecem-se pela mesma regra que o
// Cantinácio Virtual usa (assets/cantinacio-imprimir.js).
(function () {
  "use strict";

  var NOTA = "(?:Dó|Do|Ré|Re|Mi|Fá|Fa|Sol|Lá|La|Si|[A-G])(?:#|b|♯|♭)?";
  var ACORDE = new RegExp("^\\(?" + NOTA +
    "(?:m|M|maj|min|dim|aug|sus|add|º|°|\\+)?\\d*(?:sus\\d*|add\\d*|maj\\d*|M\\d*|\\+|º|°)*\\*?" +
    "(?:/" + NOTA + ")?\\)?[,.]?$");
  var NEUTRO = /^(\|+|-|–|—|\/|x\d+|\(x\d+\)|\d+x|\(\d+x\)|\.\.\.|…|%|\(|\))$/i;

  // px: o mais pequeno a que se encolhe uma música muito larga.
  var MINIMO = 6;

  function linhaDeAcordes(linha) {
    var palavras = linha.trim().split(/\s+/);
    var acordes = 0;
    for (var i = 0; i < palavras.length; i++) {
      if (!palavras[i] || NEUTRO.test(palavras[i])) continue;
      if (!ACORDE.test(palavras[i])) return false;
      acordes++;
    }
    return acordes > 0;
  }

  // Envolve cada linha de acordes num <b>; o texto do bloco não muda, por isso
  // copiar a música continua a dar exactamente o mesmo.
  function negrito(code) {
    var doc = code.ownerDocument;
    var linhas = code.textContent.split("\n");
    var pedaco = doc.createDocumentFragment();
    linhas.forEach(function (linha, i) {
      if (i) pedaco.appendChild(doc.createTextNode("\n"));
      if (!linhaDeAcordes(linha)) {
        pedaco.appendChild(doc.createTextNode(linha));
        return;
      }
      var b = doc.createElement("b");
      b.className = "wk-acorde";
      b.textContent = linha;
      pedaco.appendChild(b);
    });
    code.textContent = "";
    code.appendChild(pedaco);
  }

  function maisLonga(texto) {
    return texto.split("\n").reduce(function (maior, l) {
      return l.length > maior.length ? l : maior;
    }, "");
  }

  function lados(estilo, propriedades) {
    return propriedades.reduce(function (soma, p) {
      return soma + (parseFloat(estilo.getPropertyValue(p)) || 0);
    }, 0);
  }

  // Mede a linha mais longa (a negrito, o pior caso) e, se não couber na
  // largura disponível, encolhe a letra na proporção que falta.
  function caber(pre) {
    var code = pre.querySelector("code");
    if (!code) return;
    code.style.fontSize = "";
    var estiloPre = window.getComputedStyle(pre);
    var estiloCode = window.getComputedStyle(code);
    var base = parseFloat(estiloCode.fontSize);
    var disponivel = pre.clientWidth -
      lados(estiloPre, ["padding-left", "padding-right"]) -
      lados(estiloCode, ["padding-left", "padding-right"]);
    if (!base || !(disponivel > 0)) return;

    if (!pre.dataset.wkLinha) pre.dataset.wkLinha = maisLonga(code.textContent);
    var regua = pre.ownerDocument.createElement("span");
    regua.className = "wk-regua";
    regua.textContent = pre.dataset.wkLinha;
    code.appendChild(regua);
    var largura = regua.getBoundingClientRect().width;
    regua.remove();

    if (!largura || largura <= disponivel) return;
    var tamanho = Math.max(MINIMO, Math.floor(base * disponivel / largura * 100) / 100);
    code.style.fontSize = tamanho + "px";
  }

  function blocos() {
    var conteudo = document.querySelector(".md-content") || document;
    return Array.prototype.filter.call(conteudo.querySelectorAll("pre"), function (pre) {
      return pre.querySelector("code.language-text");
    });
  }

  var actuais = [];

  function ajustar() {
    actuais.forEach(caber);
  }

  var temporizador = null;
  function aoRedimensionar() {
    clearTimeout(temporizador);
    temporizador = setTimeout(ajustar, 150);
  }

  function arrancar() {
    actuais = blocos();
    if (!actuais.length) return;
    actuais.forEach(function (pre) {
      var code = pre.querySelector("code");
      if (!code.dataset.wkAcordes) {
        code.dataset.wkAcordes = "1";
        negrito(code);
      }
    });
    ajustar();
    // As fontes podem chegar depois da página: com elas as larguras mudam.
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(ajustar);
  }

  window.addEventListener("resize", aoRedimensionar);
  window.addEventListener("orientationchange", aoRedimensionar);

  if (window.document$ && window.document$.subscribe) {
    window.document$.subscribe(arrancar);  // navegação instantânea do Material
  } else if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", arrancar);
  } else {
    arrancar();
  }
})();
