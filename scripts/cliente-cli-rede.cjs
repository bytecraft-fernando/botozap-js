// Guarda de rede do cliente de referência da CLI (scripts/cliente-cli.mjs). Ele a
// carrega em todo processo da CLI pelo NODE_OPTIONS: qualquer conexão que não
// seja com a própria máquina é barrada antes de resolver o nome, e o destino vai
// para o arquivo de CLIENTE_CLI_REDE. Se a CLI deixar de usar a URL da API falsa,
// nenhum pedido sai para o endereço padrão, nem com a chave aleatória da rodada.
"use strict";
const { appendFileSync } = require("node:fs");
const net = require("node:net");

const DA_MAQUINA = new Set(["127.0.0.1", "::1", "localhost"]);
const conectar = net.Socket.prototype.connect;

/**
 * O host e a porta de uma chamada a `connect`, em qualquer das formas que o Node
 * aceita: opções, a lista já normalizada, ou porta e host. `null` no socket local
 * (IPC), que não sai da máquina.
 */
function destino(args) {
  const primeiro = Array.isArray(args[0]) ? args[0][0] : args[0];
  if (primeiro !== null && typeof primeiro === "object") {
    return primeiro.path ? null : { host: primeiro.host ?? "localhost", port: primeiro.port };
  }
  if (typeof primeiro === "string" && !/^\d+$/.test(primeiro)) return null;
  return { host: typeof args[1] === "string" ? args[1] : "localhost", port: primeiro };
}

net.Socket.prototype.connect = function connect(...args) {
  const alvo = destino(args);
  if (alvo && !DA_MAQUINA.has(alvo.host)) {
    const linha = `${alvo.host}:${alvo.port} (botozap ${process.argv.slice(2).join(" ")})\n`;
    if (process.env.CLIENTE_CLI_REDE) appendFileSync(process.env.CLIENTE_CLI_REDE, linha);
    throw new Error(`conexão para fora da máquina barrada pelo cliente de referência: ${alvo.host}:${alvo.port}`);
  }
  return conectar.apply(this, args);
};
