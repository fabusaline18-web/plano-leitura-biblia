// Service worker do Plano de Leitura da Bíblia.
// Guarda os arquivos do aplicativo no aparelho para ele abrir sem internet.
//
// 2.1: guarda arquivo por arquivo, com novas tentativas. Antes era
// "tudo ou nada" (cache.addAll): se um único arquivo falhasse na primeira
// abertura, nenhum ficava guardado e o aplicativo não abria sem internet.
// Agora, um ícone que falhar não derruba o resto; só o essencial
// (a página em si) precisa entrar — se nem ele entrar depois das
// tentativas, a instalação falha e o navegador tenta de novo na
// próxima abertura, em vez de ativar uma cópia quebrada.
//
// 2.1.1: cache novo (v10) para a correção chegar aos aparelhos —
// porcentagem honesta, mês/livro atuais no topo, faixa de semana,
// nome completo e ícone novo. A lógica de guardar arquivo por
// arquivo continua a mesma da 2.1.
//
// 2.2: cache novo (v11) — Configurações num lugar só, backup em
// arquivo (código antigo continua restaurável), duração livre,
// cor do aplicativo, semana começando na segunda, reiniciar
// perguntando pelo contador e imprimir/PDF. Sem lembrete diário.
//
// 2.2.1: cache novo (v12) — virada de ciclo automática: plano
// concluído (100%) com o período terminado abre direto no plano
// novo, limpo, sem desmarcar caixinha por caixinha.
const CACHE = "plano-leitura-biblia-v13";
const ESSENCIAIS = ["./", "./index.html"];
const ARQUIVOS = ESSENCIAIS.concat([
  "./manifest.webmanifest",
  "./launchericon-48x48.png",
  "./launchericon-72x72.png",
  "./launchericon-96x96.png",
  "./launchericon-144x144.png",
  "./launchericon-192x192.png",
  "./launchericon-512x512.png"
]);

function guardarComTentativas(cache, url, tentativasRestantes) {
  return cache.add(url).catch(function (erro) {
    if (tentativasRestantes <= 1) throw erro;
    return new Promise(function (resolve) { setTimeout(resolve, 400); })
      .then(function () { return guardarComTentativas(cache, url, tentativasRestantes - 1); });
  });
}

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      // Cada arquivo por si: a falha de um não cancela os outros.
      return Promise.all(ARQUIVOS.map(function (url) {
        return guardarComTentativas(cache, url, 3).then(
          function () { return { url: url, ok: true }; },
          function () { return { url: url, ok: false }; }
        );
      })).then(function (resultados) {
        const essencialFaltando = resultados.some(function (r) {
          return !r.ok && ESSENCIAIS.indexOf(r.url) >= 0;
        });
        if (essencialFaltando) {
          throw new Error("arquivo essencial não guardado; tentar de novo na próxima abertura");
        }
      });
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (nomes) {
        return Promise.all(nomes.map(function (nome) {
          return nome === CACHE ? null : caches.delete(nome);
        }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  if (event.request.method !== "GET") return;
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then(function (guardado) {
      if (guardado) return guardado;
      return fetch(event.request).then(function (resposta) {
        // Só guarda respostas boas; erro do servidor não vira cópia "oficial".
        if (resposta && resposta.ok) {
          const copia = resposta.clone();
          caches.open(CACHE).then(function (cache) { cache.put(event.request, copia); });
        }
        return resposta;
      }).catch(function () {
        if (event.request.mode === "navigate") return caches.match("./index.html");
        throw new Error("sem conexão e sem cópia guardada");
      });
    })
  );
});
