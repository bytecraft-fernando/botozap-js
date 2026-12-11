// Registro do protocolo entre um app e o MCP stdio. O app sobe este script no
// lugar do bin; ele sobe o bin, repassa os bytes nos dois sentidos sem mudar nada
// e grava, numa linha por mensagem JSON-RPC:
//
//   - quem mandou (`app` ou `mcp`) e o nome do método;
//   - no `initialize` do app, a versão do protocolo pedida e as capacidades do app;
//   - na resposta do MCP ao `initialize`, a versão negociada e as capacidades do MCP.
//
// Nunca grava argumento, resultado, token, ambiente nem conteúdo: a resposta que
// não é do `initialize` não entra, e da mensagem com método só entra o nome.
//
//   node packages/mcp/scripts/registro-stdio.mjs --pasta <pasta>
//   node packages/mcp/scripts/registro-stdio.mjs --pasta <pasta> -- pnpm dlx @botozap/mcp@<versão>
//
// Sem comando depois do `--`, ele sobe o `dist/index.js` deste pacote com o mesmo
// `node`. Cada processo grava um arquivo novo na pasta, com a hora e o pid no nome:
// o app que abre duas sessões ao mesmo tempo não mistura as linhas.

import { spawn } from "node:child_process";
import { appendFileSync, mkdirSync } from "node:fs";
import { constants } from "node:os";
import { join, resolve } from "node:path";
import { StringDecoder } from "node:string_decoder";
import { fileURLToPath } from "node:url";
import { ehPrincipal } from "../../../scripts/principal.mjs";

const BIN = fileURLToPath(new URL("../dist/index.js", import.meta.url));
const USO = "Uso: registro-stdio.mjs --pasta <pasta> [-- <comando> [argumentos...]]";

function objeto(valor) {
  return valor !== null && typeof valor === "object" && !Array.isArray(valor);
}

/**
 * As linhas do registro de uma mensagem JSON-RPC (ou de um lote) que `de` mandou.
 * `initializes` guarda os ids dos `initialize` do app em aberto, para achar a
 * resposta deles; a função o atualiza e não faz mais nada.
 */
export function linhasDoRegistro(mensagem, de, initializes) {
  if (Array.isArray(mensagem)) return mensagem.flatMap((item) => linhasDoRegistro(item, de, initializes));
  if (!objeto(mensagem)) return [];
  if (typeof mensagem.method === "string") {
    if (mensagem.method !== "initialize" || de !== "app") return [{ de, metodo: mensagem.method }];
    if (mensagem.id !== undefined) initializes.add(JSON.stringify(mensagem.id));
    return [{ de, metodo: "initialize", ...protocoloECapacidades(mensagem.params, "protocolVersion") }];
  }
  if (de !== "mcp" || !initializes.delete(JSON.stringify(mensagem.id))) return [];
  return [{ de, resposta: "initialize", ...protocoloECapacidades(mensagem.result, "protocolVersion") }];
}

/** Só a versão do protocolo e as capacidades de `params` ou `result` do `initialize`. */
function protocoloECapacidades(corpo, campo) {
  if (!objeto(corpo)) return {};
  return {
    ...(typeof corpo[campo] === "string" ? { protocolo: corpo[campo] } : {}),
    ...(objeto(corpo.capabilities) ? { capacidades: corpo.capabilities } : {}),
  };
}

/**
 * Lê um sentido do stdio em linhas, como o transporte stdio do MCP: uma mensagem
 * JSON por linha. Devolve a função que recebe cada pedaço de bytes. A linha que
 * não é JSON não entra no registro.
 */
export function leitorDeLinhas(aCadaMensagem) {
  const decodificador = new StringDecoder("utf8");
  let resto = "";
  return (pedaco) => {
    const linhas = (resto + decodificador.write(pedaco)).split("\n");
    resto = linhas.pop() ?? "";
    for (const linha of linhas) {
      if (!linha.trim()) continue;
      try {
        aCadaMensagem(JSON.parse(linha));
      } catch {
        // Não é JSON-RPC: os bytes seguem para o outro lado, e o registro não guarda nada.
      }
    }
  };
}

/** Antes do `--`, só `--pasta <pasta>`; qualquer outra coisa é erro. */
function lerArgumentos(argv) {
  const separador = argv.indexOf("--");
  const opcoes = separador === -1 ? argv : argv.slice(0, separador);
  const comando = separador === -1 ? [process.execPath, BIN] : argv.slice(separador + 1);
  const [nome, pasta, ...sobra] = opcoes;
  if (nome !== "--pasta" || !pasta || pasta.startsWith("--") || sobra.length > 0 || comando.length === 0) throw new Error(USO);
  return { pasta: resolve(pasta), comando };
}

function principal() {
  const { pasta, comando } = lerArgumentos(process.argv.slice(2));
  mkdirSync(pasta, { recursive: true, mode: 0o700 });
  const arquivo = join(pasta, `${new Date().toISOString().replace(/[:.]/g, "-")}-${process.pid}.jsonl`);
  const initializes = new Set();
  let falhouAoGravar = false;
  const gravar = (linha) => {
    try {
      appendFileSync(arquivo, `${JSON.stringify(linha)}\n`, { mode: 0o600 });
    } catch (causa) {
      // O app segue com o MCP: sem o registro, a rodada não vale, e o aviso diz isso uma vez.
      if (!falhouAoGravar) console.error(`[registro-stdio] não gravou em ${arquivo}: ${causa.message}`);
      falhouAoGravar = true;
    }
  };
  const registrar = (de) => leitorDeLinhas((mensagem) => linhasDoRegistro(mensagem, de, initializes).forEach(gravar));

  const [executavel, ...argumentos] = comando;
  const mcp = spawn(executavel, argumentos, { stdio: ["pipe", "pipe", "inherit"] });
  mcp.on("error", (causa) => {
    console.error(`[registro-stdio] não subiu o MCP: ${causa.message}`);
    process.exit(1);
  });
  process.stdin.on("data", registrar("app"));
  process.stdin.pipe(mcp.stdin);
  mcp.stdout.on("data", registrar("mcp"));
  mcp.stdout.pipe(process.stdout);
  // O app que fecha o stdin antes do MCP ler tudo deixa o pipe quebrado: não é erro do registro.
  mcp.stdin.on("error", () => {});
  // O app que fecha o stdout não lê mais nada: o MCP sai junto.
  process.stdout.on("error", () => mcp.kill("SIGTERM"));
  for (const sinal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(sinal, () => mcp.kill(sinal));
  // Sem o MCP, o registro sai com o código dele (128 + o sinal, como o shell) e solta
  // o stdin do app, que é o que ainda prende o processo.
  mcp.on("close", (codigo, sinal) => {
    process.exitCode = codigo ?? 128 + (constants.signals[sinal] ?? 0);
    process.stdin.unpipe(mcp.stdin);
    process.stdin.destroy();
  });
}

if (ehPrincipal(import.meta.url)) {
  try {
    principal();
  } catch (causa) {
    console.error(`[registro-stdio] ${causa instanceof Error ? causa.message : String(causa)}`);
    process.exit(1);
  }
}
