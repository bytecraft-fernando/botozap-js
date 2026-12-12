/**
 * Segura aberto o corpo de um GET/SSE feito pelo `fetch`, até o teste abortar o
 * pedido ou o servidor fechar o stream.
 *
 * O undici cancela o corpo não lido de um `Response` que o coletor de lixo
 * recolhe. Sem quem leia, o GET fecha no meio do teste, numa hora que depende do
 * GC: o servidor deixa de contar o pedido, e a sessão fica ociosa sem o teste
 * saber. O leitor trava o corpo e o drena, e `open` diz se o stream continua
 * aberto.
 */
export function holdStream(response: Response): { readonly open: boolean } {
  const reader = response.body!.getReader();
  const state = { open: true };
  void (async () => {
    try {
      while (!(await reader.read()).done);
    } catch {
      // O abort do teste ou a conexão que cai também encerram o stream.
    }
    state.open = false;
  })();
  return state;
}
