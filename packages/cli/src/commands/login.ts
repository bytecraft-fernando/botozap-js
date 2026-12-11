import { Command } from "commander";
import { createInterface } from "node:readline";
import { stdin, stdout, stderr } from "node:process";
import { Writable } from "node:stream";
import { setConfigValue, configPath, maskKey } from "../config.js";
import { printJson, resolveFormat, dim } from "../output.js";
import { ask } from "./shared.js";
import pc from "picocolors";

/**
 * Pergunta a chave sem ecoar a digitação. Num terminal o readline põe o stdin
 * em modo raw (o terminal para de ecoar) e ecoa cada tecla ele mesmo, pelo
 * output. O output é um stream que repassa a `screen` e fica mudo depois da
 * pergunta, então a chave não aparece na tela nem fica no scrollback. Trocar
 * `rl._writeToOutput` não funciona: o readline do Node escreve por um método
 * interno. Num pipe/redirect não há eco, então não mascaramos — o
 * `botozap login < chave.txt` / `echo … | botozap login` funciona. Sem `screen`,
 * a pergunta não aparece. Ctrl+D ou stdin vazio valem como nenhuma chave.
 */
async function askKey(screen: NodeJS.WritableStream | undefined): Promise<string> {
  const interativo = Boolean(stdin.isTTY);
  let mudo = false;
  const output = new Writable({
    write(chunk, _encoding, done) {
      if (!mudo) screen?.write(chunk);
      done();
    },
  });
  const rl = createInterface({ input: stdin, output, terminal: interativo });
  try {
    // A pergunta é escrita já na chamada; só o que vem depois fica mudo.
    const pergunta = ask(rl, "Cole sua API key: ");
    mudo = interativo;
    const key = ((await pergunta) ?? "").trim();
    // O Enter final também foi suprimido pela máscara: reponha a quebra.
    if (interativo) screen?.write("\n");
    return key;
  } finally {
    rl.close();
  }
}

/**
 * `botozap login` — STUB amigável.
 *
 * O BotoZap ainda não tem login OAuth por navegador.
 * Por isso este comando apenas (1) explica como criar uma API key no painel,
 * em /chaves, e (2) oferece colar a chave para gravá-la no config local.
 * Com `-o json`, o stdout leva só o resultado e o stderr fica só com o JSON de
 * erro, quando houver: sem instruções nem avisos. A única exceção é a pergunta
 * quando o stdin é um terminal, no stderr, porque alguém precisa vê-la para
 * responder.
 */
export function registerLogin(program: Command): void {
  program
    .command("login")
    .description("Instruções para autenticar e gravar sua API key (stub)")
    .option("--api-key <chave>", "grava a chave informada sem perguntar")
    .action(async (_opts, cmd: Command) => {
      const globals = cmd.optsWithGlobals();
      const json = resolveFormat(globals.output) === "json";
      const say = (line: string) => {
        if (!json) stdout.write(line + "\n");
      };

      say(pc.bold("Autenticação do BotoZap CLI"));
      say("");
      say("Ainda não há login por navegador (OAuth). Use uma API key do painel:");
      say(`  1. Acesse ${pc.cyan("https://botozap.com.br/chaves")}`);
      say("  2. Crie uma chave (formato bz_live_…)");
      say("  3. Cole a chave abaixo (ou rode com --api-key).");
      say("");

      // O programa também declara `--api-key` global, e o commander entrega o valor
      // a ela mesmo depois de `login`; por isso a chave vem de `optsWithGlobals`.
      // Com -o json, a pergunta só aparece (no stderr) quando há alguém no terminal.
      const promptTo = !json ? stdout : stdin.isTTY ? stderr : undefined;
      const key = (globals.apiKey as string | undefined) || (await askKey(promptTo));

      if (!key) {
        if (json) return printJson({ saved: false, path: configPath() });
        say(dim("Nenhuma chave informada. Nada foi gravado."));
        return;
      }
      if (!key.startsWith("bz_")) {
        say(pc.yellow("Aviso: a chave não começa com `bz_`. Gravando mesmo assim."));
      }

      setConfigValue("apiKey", key);
      if (json) return printJson({ saved: true, path: configPath(), apiKey: maskKey(key) });
      say(pc.green("Chave gravada com sucesso."));
      say(dim(`Arquivo: ${configPath()}`));
      say(dim("Verifique com `botozap status`."));
    });
}
