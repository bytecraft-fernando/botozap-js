/**
 * Espera a condição até o prazo. Com `explain`, a falha diz o estado que o teste
 * vê naquela hora, para a próxima falha se explicar sozinha.
 */
export async function waitUntil(
  predicate: () => boolean,
  timeoutMs: number,
  intervalMs = 5,
  explain?: () => string,
): Promise<void> {
  const deadline = performance.now() + timeoutMs;
  while (!predicate()) {
    if (performance.now() >= deadline) {
      throw new Error(explain ? `condição não atingida: ${explain()}` : "condição não atingida");
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

export function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  message = "operação não concluída",
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(message)), timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timeout);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timeout);
        reject(error);
      },
    );
  });
}
