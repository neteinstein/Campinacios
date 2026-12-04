// Traduz para português os textos da janela de pesquisa do Zensical.
//
// No Zensical 0.1.x, a janela de pesquisa tem os textos escritos em inglês
// no próprio código ("39 results", "Close search", "Filters"...) e não lê as
// traduções do tema (https://github.com/zensical/zensical/issues/16). A
// janela fica dentro de um Shadow DOM aberto, por isso este script tem de ser
// carregado antes do bundle do tema (em overrides/main.html, no bloco
// extrahead) para vigiar os Shadow DOM à medida que são criados.
//
// Só mexe dentro de Shadow DOM: no MkDocs/Material, que não os usa na
// pesquisa, não faz nada. Pode ser retirado quando o Zensical traduzir a
// janela sozinho.
(function () {
  "use strict";

  var fixos = {
    "No results": "Nenhum resultado",
    "Loading search…": "A carregar a pesquisa…",
    "Search": "Pesquisar",
    "Search results": "Resultados da pesquisa",
    "Close search": "Fechar a pesquisa",
    "Filters": "Filtros",
    "Tags": "Etiquetas"
  };

  function traduzir(texto) {
    if (!texto) return null;
    var limpo = texto.trim();
    var m = /^([\d,]+) (result|results)$/.exec(limpo);
    if (m) {
      var numero = m[1].replace(/,/g, " ");
      return numero + (m[2] === "result" ? " resultado" : " resultados");
    }
    return Object.prototype.hasOwnProperty.call(fixos, limpo) ? fixos[limpo] : null;
  }

  function traduzirTexto(no) {
    var novo = traduzir(no.nodeValue);
    if (novo) no.nodeValue = novo;
  }

  function traduzirAtributos(el) {
    if (!el.getAttribute) return;
    ["aria-label", "placeholder", "title"].forEach(function (nome) {
      var novo = traduzir(el.getAttribute(nome));
      if (novo) el.setAttribute(nome, novo);
    });
  }

  function percorrer(raiz) {
    var andar = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
    var no;
    while ((no = andar.nextNode())) traduzirTexto(no);
    traduzirAtributos(raiz);
    if (raiz.querySelectorAll) {
      raiz.querySelectorAll("[aria-label],[placeholder],[title]").forEach(traduzirAtributos);
    }
  }

  function vigiar(sombra) {
    if (sombra.__pesquisaPt) return;
    sombra.__pesquisaPt = true;
    new MutationObserver(function (mudancas) {
      mudancas.forEach(function (m) {
        if (m.type === "characterData") traduzirTexto(m.target);
        else if (m.type === "attributes") traduzirAtributos(m.target);
        else m.addedNodes.forEach(function (n) {
          if (n.nodeType === 3) traduzirTexto(n);
          else if (n.nodeType === 1) percorrer(n);
        });
      });
    }).observe(sombra, {
      subtree: true, childList: true, characterData: true,
      attributes: true, attributeFilter: ["aria-label", "placeholder", "title"]
    });
    percorrer(sombra);
  }

  // Os Shadow DOM criados depois de este script correr.
  var original = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (opcoes) {
    var sombra = original.call(this, opcoes);
    if (opcoes && opcoes.mode === "open") vigiar(sombra);
    return sombra;
  };

  // Por segurança, os que já existirem quando a página acabar de carregar.
  document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll("*").forEach(function (el) {
      if (el.shadowRoot) vigiar(el.shadowRoot);
    });
  });
})();
