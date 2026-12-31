// Caixa de pesquisa das músicas do Cantinácio (docs/Movimento/Cantinácio.md),
// logo por baixo dos botões. Procura em todas as músicas da versão online do
// Cantinácio — as páginas das secções aqui do site —, pelo título, pelo autor
// ou pela letra, e leva a música onde ela está. As páginas são lidas à medida
// que fazem falta (na primeira pesquisa) e guardadas até se sair da página,
// por isso os resultados estão sempre tão actualizados como o site.
(function () {
  "use strict";

  // As secções da versão online, pela ordem em que aparecem no Cantinácio.
  var SECCOES = [
    { pagina: "Campinácios", titulo: "Campinácios" },
    { pagina: "Camtil", titulo: "Camtil" },
    { pagina: "Cânticos", titulo: "Cânticos" },
    { pagina: "Estrangeiras", titulo: "Estrangeiras" },
    { pagina: "Gambozinos", titulo: "Gambozinos" },
    { pagina: "Portuguesas", titulo: "Portuguesas" },
    { pagina: "Musiquitas", titulo: "Musiquitas" },
    { pagina: "Lengalengas", titulo: "Lengalengas" },
    { pagina: "Aplausos", titulo: "Aplausos" }
  ];

  var MAXIMO = 40;  // resultados mostrados de cada vez

  function norm(s) {
    return (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/\s+/g, " ").trim();
  }

  function texto(el) {
    var c = el.cloneNode(true);
    c.querySelectorAll(".headerlink").forEach(function (a) { a.remove(); });
    return c.textContent.trim();
  }

  // Lê uma página de secção e devolve uma entrada por música: o título, a
  // ligação para a música e a letra, para se poder procurar nela.
  function ler(seccao, base) {
    var url = new URL("Cantin%C3%A1cio/" + encodeURIComponent(seccao.pagina) + ".html", base).href;
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(seccao.pagina + ": " + r.status);
      return r.text();
    }).then(function (html) {
      var doc = new DOMParser().parseFromString(html, "text/html");
      var artigo = doc.querySelector("article.md-content__inner") || doc.body;
      var musicas = [];
      var actual = null;
      var dentro = false;
      Array.prototype.forEach.call(artigo.children, function (el) {
        if (el.tagName === "H2") {
          dentro = /^(Músicas|Musiquitas|Aplausos|Lengalengas)$/.test(texto(el));
          actual = null;
          return;
        }
        if (el.tagName === "HR") { dentro = false; actual = null; return; }
        if (!dentro) return;
        if (el.tagName === "H3") {
          actual = {
            titulo: texto(el),
            seccao: seccao.titulo,
            url: url + "#" + el.id,
            letra: ""
          };
          musicas.push(actual);
          return;
        }
        if (actual) actual.letra += texto(el) + "\n";
      });
      musicas.forEach(function (m) {
        m.chaveTitulo = norm(m.titulo);
        m.chave = m.chaveTitulo + " " + norm(m.letra);
      });
      return musicas;
    }).catch(function () { return []; });  // uma secção que falhe não trava a pesquisa
  }

  var musicas = null;

  function carregar(base) {
    if (!musicas) {
      musicas = Promise.all(SECCOES.map(function (s) { return ler(s, base); }))
        .then(function (listas) {
          return listas.reduce(function (todas, l) { return todas.concat(l); }, []);
        });
    }
    return musicas;
  }

  // A primeira linha da letra onde aparecem todas as palavras procuradas; é
  // ela que se mostra por baixo do título, para se perceber o porquê.
  function excerto(m, termos) {
    var linhas = m.letra.split("\n");
    for (var i = 0; i < linhas.length; i++) {
      var linha = linhas[i].trim();
      if (!linha) continue;
      var chave = norm(linha);
      var todas = termos.every(function (t) { return chave.indexOf(t) !== -1; });
      if (todas) return linha.length > 120 ? linha.slice(0, 120) + "…" : linha;
    }
    return "";
  }

  function init(caixa) {
    if (caixa.dataset.pronta) return;
    caixa.dataset.pronta = "1";

    var base = window.location.href;

    var input = document.createElement("input");
    input.type = "search";
    input.placeholder = "Procurar uma música por título ou por letra…";
    input.setAttribute("aria-label", "Procurar músicas no Cantinácio");
    caixa.appendChild(input);

    var estado = document.createElement("p");
    estado.className = "wk-pesquisa-musicas__estado";
    estado.setAttribute("role", "status");
    caixa.appendChild(estado);

    var lista = document.createElement("ol");
    lista.className = "wk-pesquisa-musicas__resultados";
    caixa.appendChild(lista);

    function mostrar(encontradas, termos) {
      lista.textContent = "";
      encontradas.slice(0, MAXIMO).forEach(function (m) {
        var li = document.createElement("li");
        var a = document.createElement("a");
        a.href = m.url;
        a.textContent = m.titulo;
        li.appendChild(a);
        var onde = document.createElement("span");
        onde.className = "wk-pesquisa-musicas__seccao";
        onde.textContent = " — " + m.seccao;
        li.appendChild(onde);
        var linha = excerto(m, termos);
        if (linha) {
          var p = document.createElement("span");
          p.className = "wk-pesquisa-musicas__excerto";
          p.textContent = linha;
          li.appendChild(p);
        }
        lista.appendChild(li);
      });
      if (!encontradas.length) {
        estado.textContent = "Nenhuma música encontrada.";
      } else if (encontradas.length > MAXIMO) {
        estado.textContent = encontradas.length + " músicas encontradas; mostram-se as primeiras " +
          MAXIMO + ".";
      } else {
        estado.textContent = encontradas.length === 1
          ? "1 música encontrada." : encontradas.length + " músicas encontradas.";
      }
    }

    var pedido = 0;
    function procurar() {
      var termos = norm(input.value).split(" ").filter(Boolean);
      var meu = ++pedido;
      if (!termos.length) {
        lista.textContent = "";
        estado.textContent = "";
        return;
      }
      estado.textContent = "A procurar…";
      carregar(base).then(function (todas) {
        if (meu !== pedido) return;  // já se escreveu outra coisa
        var encontradas = todas.filter(function (m) {
          return termos.every(function (t) { return m.chave.indexOf(t) !== -1; });
        });
        // Primeiro as que têm as palavras no título, depois por ordem alfabética.
        encontradas.sort(function (a, b) {
          var ta = termos.every(function (t) { return a.chaveTitulo.indexOf(t) !== -1; });
          var tb = termos.every(function (t) { return b.chaveTitulo.indexOf(t) !== -1; });
          if (ta !== tb) return ta ? -1 : 1;
          return a.chaveTitulo.localeCompare(b.chaveTitulo, "pt");
        });
        mostrar(encontradas, termos);
      }).catch(function () {
        if (meu === pedido) estado.textContent = "Não foi possível ler as músicas do site.";
      });
    }

    var temporizador = null;
    input.addEventListener("input", function () {
      clearTimeout(temporizador);
      temporizador = setTimeout(procurar, 200);
    });
    // Começa a ler as páginas mal se toque na caixa, para a primeira
    // pesquisa não ter de esperar.
    input.addEventListener("focus", function () { carregar(base); });
  }

  function arrancar() {
    document.querySelectorAll(".wk-pesquisa-musicas").forEach(init);
  }

  if (window.document$ && window.document$.subscribe) {
    window.document$.subscribe(arrancar);  // navegação instantânea do Material
  } else if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", arrancar);
  } else {
    arrancar();
  }
})();
