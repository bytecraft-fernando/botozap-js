# Publicação dos pacotes

O `@botozap/sdk`, o `@botozap/cli` e o `@botozap/mcp` saem pelo `scripts/publicar.mjs`, num terminal
interativo de quem mantém os pacotes, com login no npm e 2FA. O CI não publica nem recebe token do npm.

O fluxo tem três passos, sempre nesta ordem:

| Passo | Comando | O que faz |
| --- | --- | --- |
| Preparar | `pnpm release:preparar` | Constrói e empacota os três com o pnpm, uma vez. Roda o `gate:tarballs` e o `gate:tipos-sdk` nesses arquivos e grava o `publicacao.json` com o commit, as versões, o canal e os hashes de cada tarball. |
| Publicar | `pnpm release:publicar <pasta>` | Publica com `npm publish` os arquivos que o preparar validou, na ordem SDK, CLI e MCP, e confere o que chegou ao registro. |
| Verificar | `pnpm release:verificar <pasta>` | Instala do registro as versões publicadas num projeto vazio, sem override, e roda os passos do `gate:tarballs`. |

`pnpm release:ensaio` roda os três passos contra um registro local (Verdaccio), sem publicar nada no
npm. Use antes de cada publicação e sempre que mexer no fluxo.

Não use o `pnpm changeset publish` nem o `npm publish` ou o `pnpm publish` na pasta de um pacote. Eles
empacotam de novo e publicam sem passar pelos gates. O `prepublishOnly` dos três pacotes falha de
propósito para barrar esses comandos.

## Canais

O canal sai da versão. Não há opção para escolher a dist-tag.

| Versão | Dist-tag | Exemplo |
| --- | --- | --- |
| `X.Y.Z` | `latest` | `1.0.0`, `1.2.3` |
| `X.Y.Z-rc.N` | `next` | `1.0.0-rc.0`, `1.0.0-rc.1` |

Outra pré-versão (`-beta.1`, `-rc`) é recusada no preparar. O publicar também recusa:

- uma versão estável menor que a `latest` do registro, porque o npm puxaria a `latest` para trás;
- um rc menor que a `latest`, porque é candidata de uma versão que já saiu;
- um rc menor que a `next`, porque puxaria a `next` para trás.

Depois de um rc, ele confere que a `latest` não mudou.

O COMPATIBILITY.md prevê uma terceira dist-tag: depois de uma 2.0, as correções da 1.x saem na dist-tag
da série (`v1`). Ela entra no fluxo junto com a 2.0. Sem ela, o publicar recusa a correção da 1.x, porque
é menor que a `latest`.

## O que o publicar recusa

Antes de pedir a confirmação, o publicar confere os três pacotes de uma vez. Se um deles tiver problema,
nada sai. Ele recusa:

- o checkout em outro commit que o da preparação, ou com alterações;
- uma pasta que já publicou em outro registro;
- fora da `main`, um registro que não seja da própria máquina (o ensaio roda em qualquer branch);
- um tarball que mudou depois do preparar (o sha512 não bate);
- um tarball que o `verify-package.mjs` recusa, o mesmo que o `gate:tarballs` roda no CI:
  - dependência local (`workspace:`, `file:`, `git+file:`, `link:`, `portal:`, `catalog:` ou caminho)
    em qualquer campo de dependência, inclusive `devDependencies`;
  - `bundleDependencies` ou `bundledDependencies` não vazio, que levaria o `node_modules` desta máquina
    no lugar da versão do registro;
  - `private`, ou versão fora de `X.Y.Z` e `X.Y.Z-rc.N`;
  - `engines.node` diferente do que o COMPATIBILITY.md exige (a frase da seção "Runtimes");
  - `publishConfig` além do `access`;
  - um caminho do manifesto que não está no tarball: `main`, `module`, `types`, `typings`, cada `bin`
    (como objeto ou texto) e cada alvo do `exports`, em qualquer profundidade. O alvo do `exports`
    precisa começar com `./`, e um alvo com `*` precisa casar com pelo menos um arquivo;
  - na CLI e no MCP, o SDK pedido por outra coisa que não `^<versão do SDK desta pasta>`: a versão
    exata, `*`, uma faixa mais larga ou o SDK fora de `dependencies` (inclusive só em
    `peerDependencies`);
- uma versão que já está no registro com outros bytes;
- uma versão que puxaria para trás a `latest` ou, num rc, a `next`;
- uma versão que já está no registro igual, mas com a dist-tag do canal apontando para outra versão;
- um rc que está na `latest` de um pacote que já tem versão estável. No pacote novo, o registro põe a
  `latest` na primeira versão, mesmo que ela seja um rc.

A versão com outros bytes aparece quando o pacote mudou sem versão nova: o README, o CHANGELOG, a
LICENSE, o `package.json` ou o compilado. Por exemplo, uma release só da CLI com o README do MCP
alterado. O conserto é acrescentar um changeset do pacote que mudou e fazer o PR de versão.

Num registro que não seja da própria máquina, o publicar só segue num terminal e com a confirmação
digitada. A cada pacote, ele lê o registro de novo e repete as recusas que dependem dele. Antes da CLI e
do MCP, espera aparecer no registro o SDK de que cada um depende, com o conteúdo validado. Logo antes de
cada `npm publish`, confere o arquivo outra vez. Depois, lê o `dist.integrity` do registro e o compara
com o arquivo.

A última recusa antes do `npm publish` é a trava do canal. Ela roda depois da confirmação, pacote a
pacote, nos argumentos que vão para o npm: a dist-tag tem de ser a que a versão do próprio tarball pede,
a `next` para o rc e a `latest` para a versão estável. Ela não usa a regra do canal que gravou o
`publicacao.json`, e por isso pega um defeito nessa regra. Se a dist-tag não bate, o publicar para com
"o npm publish não rodou", e aquele pacote não sai. Os de antes, que passaram pela trava, já estão no
registro com a dist-tag certa.

O pnpm empacota e o npm publica. O `pnpm pack` troca o `workspace:^` da CLI e do MCP pela faixa
`^<versão do SDK>` no tarball. Uma pasta publicada direto pelo npm levaria o `workspace:^`, como levou o
`workspace:*` na 0.2.5 do MCP. O `npm publish` de um `.tgz` sobe os bytes do arquivo e não roda o
`prepublishOnly`.

Toda versão nova do SDK sobe também a CLI e o MCP, numa patch, porque o `.changeset/config.json` liga o
`updateInternalDependents: "always"`. Sem isso, numa patch só do SDK, o Changesets não sobe os dois (a
versão nova cabe na faixa), e a CLI e o MCP sairiam na mesma versão com outra faixa no tarball: o
publicar recusaria a versão que já está no registro com outros bytes.

## Roteiro

### 0. A versão na `main`

A versão nova entra por um PR `chore(release)` com o `pnpm changeset version`, que consome os changesets
e atualiza versões e CHANGELOGs. Publique depois do merge, com o CI verde no commit. O preparar recusa um
commit com changeset pendente: fora do modo pre, qualquer `.changeset/*.md` além do README; no modo pre,
o changeset que não está no `.changeset/pre.json`.

A `main` está no modo pre da 1.0: o PR do rc (#161) levou o SDK, a CLI e o MCP à `1.0.0-rc.0`, que
sai na `next`. Na `latest` estão o SDK 0.33.0, a CLI 0.28.0 e o MCP 0.30.0, publicados em 12/12/2026, os
primeiros por este roteiro. O SDK 0.32.0, a CLI 0.27.0 e o MCP 0.29.0, versionados em 04/12/2026, não
foram ao npm: o que eles traziam saiu na 0.33.0, na 0.28.0 e na 0.30.0. Os blocos deles continuam nos
CHANGELOGs, e quem atualiza das versões publicadas antes delas (SDK 0.31.0, CLI 0.26.0 e MCP 0.28.0)
lê os dois blocos.

O rc da 1.0 segue o modo pre:

1. O PR do rc rodou `pnpm changeset pre enter rc` e acrescentou o changeset da versão
   (`.changeset/versao-1-0.md`, `major` nos três). O `pnpm changeset version` gerou a `1.0.0-rc.0`.
2. Ainda em modo pre, cada `pnpm changeset version` com changesets novos gera o rc seguinte (`rc.1`,
   `rc.2`).
3. Para a versão final, rode `pnpm changeset pre exit` e o `pnpm changeset version`, que gera a `1.0.0`.
   Esse `version` também grava `"version": null` no `package.json` e um `CHANGELOG.md` com `## null` nos
   dois exemplos privados sem versão (`examples/mcp-sandbox` e `examples/webhook-receiver`): tire isso à
   mão no PR da 1.0.0.

O `.changeset/pre.json` fica no repositório enquanto o modo pre durar, e os changesets consumidos ficam
na pasta até o `pre exit`.

### 1. Checkout

```sh
git switch main
git pull --ff-only
git status --short
pnpm install --frozen-lockfile
npm whoami
```

Confira que o `git status` não mostra nada e que o `npm whoami` responde com a conta que publica os
pacotes. Sem login, rode `npm login` antes.

### 2. Ensaio

```sh
pnpm release:ensaio
```

Ele trabalha numa cópia do commit atual, e o seu checkout não muda. Publica por dois caminhos:

- **latest:** as versões que vão sair. Com changeset pendente, a cópia roda o `pnpm changeset version`,
  como o PR de versão vai fazer;
- **next:** um rc sintético, feito na mesma cópia pelo modo pre (`pre enter rc`, um changeset `major` dos
  três e o `version`). O `pre.json` e as versões ficam só na cópia.

Com a `main` no modo pre, como agora, o caminho latest publica o rc da `main`, e o next, o rc seguinte,
sem o `pre enter`. Nesse modo, a conferência da versão estável na `latest`, descrita abaixo, não acontece:
o caminho latest publica a `rc.0` num Verdaccio vazio, que põe a `latest` nela, e o next prova que a
`rc.1` não muda essa `latest`. No npm, quem confere que o rc não muda a `latest` estável é o publicar:
depois de cada pacote, o `conferirTags` de `scripts/publicar.mjs` lê as dist-tags de novo e para se a
`latest` mudou, com teste próprio em `scripts/publicar.test.mjs`.

Depois de cada caminho, ele lê as dist-tags do Verdaccio e confere a versão estável na `latest` e o rc
na `next`, sem mudar a `latest`. Confere também que cada passo do gate deixou a sua marca no log, na
conta certa (os tarballs validados, os exports, os clientes da CLI, o cliente MCP tools-only, os tipos
do SDK, a instalação pelo consumidor do registro, a leitura do registro). Um passo que sai sem conferir
nada reprova o ensaio, e a mensagem diz que a conta não bate e em qual passo. Antes de publicar, prova
que a guarda de rede barra o npm e que o publicar recusa um registro que não é da máquina. Ele termina
com "Ensaio aprovado" e lista os pedidos de publicação que o Verdaccio aceitou, um por pacote em cada
caminho. O `NODE_ENV` e a cor do terminal de quem roda não mudam o resultado. Se reprovar, não siga: o
defeito é do fluxo ou do pacote, e se corrige num PR.

O CI roda o mesmo ensaio, no Node 24 e sem segredo nenhum, em todo PR e na `main`.

### 3. Preparar

```sh
pnpm release:preparar
```

Confira:

- o commit impresso é o da `main` que você quer publicar;
- cada pacote saiu com a versão e a dist-tag esperadas;
- o comando termina com o próximo passo e a pasta. Por padrão, ela é `$TMPDIR/botozap-publicacao-`
  seguido dos 12 primeiros caracteres do commit.

O preparar apaga o `dist` dos três pacotes antes de construir: um arquivo que sobrou de outro build não
entra no tarball.

`--saida <pasta>` escolhe outra pasta. Ela precisa estar vazia.

### 4. Publicar

```sh
pnpm release:publicar <pasta>
```

Ele mostra o registro e o que vai sair, com o hash de cada pacote, e pede que você digite `publicar`. O
npm pede o 2FA a cada pacote. Ao fim, o `publicacao.json` da pasta tem, de cada pacote:

- `situacao`: `publicado` por esta pasta, ou `ja_estava` igual ao validado;
- `integrity_no_registro`;
- as dist-tags antes e depois;
- quem publicou e quando.

Ele tem também as `rodadas`: quem rodou o publicar, quando e o que aconteceu com cada pacote. Uma
retomada acrescenta uma rodada e não apaga o que a anterior registrou.

### 5. Verificar

```sh
pnpm release:verificar <pasta>
```

O consumidor instala as três versões exatas do registro, sem override. Ele confere:

- que o lockfile tem o `integrity` validado de cada pacote;
- que a CLI e o MCP resolvem do registro um SDK da faixa que pedem: o publicado junto ou um mais novo da
  mesma faixa;
- os imports ESM e CJS, os exports, os tipos e os bins;
- a CLI em script e um cliente MCP real.

### 6. Registro

Anexe o `<pasta>/publicacao.json` na issue da release. Ele junta o commit, as versões, os hashes, as
dist-tags e o resultado da verificação. Confira à mão as dist-tags de cada pacote:

```sh
npm view @botozap/sdk dist-tags
npm view @botozap/cli dist-tags
npm view @botozap/mcp dist-tags
```

## Smoke do candidato no sandbox

O `pnpm smoke:candidato` instala o SDK, a CLI e o MCP do candidato numa pasta temporária e confere, contra a
API de verdade:

- os envios aos números fictícios do sandbox e os Eventos de cada um;
- a recusa sem `to`;
- a CLI em script;
- o MCP pelo stdio, com a queda do processo e a volta pelo cursor;
- que tudo o que a chave lista é do sandbox.

Nenhuma mensagem real sai. O script precisa, no ambiente, de uma chave sandbox (`bz_sandbox_`) com os escopos
`messages:send`, `messages:read` e `events:read` em `BOTOZAP_API_KEY`, e da URL da API em `BOTOZAP_API_URL`.
Outra chave é recusada antes de qualquer pedido.

| Candidato | Comando | Quando |
| --- | --- | --- |
| Os tarballs do preparar | `pnpm smoke:candidato --tarballs <pasta>` | Depois do passo 3, com a pasta dele, antes de publicar. |
| A versão publicada | `pnpm smoke:candidato --versao <versão>` | Depois do passo 4, quando os três pacotes saíram nessa versão. |
| O preparar do commit | `pnpm smoke:candidato` | No commit da versão. Num commit com changeset pendente, ele avisa e pula. |

O `--versao` instala os três pacotes na mesma versão, mas o `.changeset/config.json` não prende as versões
umas às outras (`fixed` vazio). Elas só coincidem quando o PR de versão leva os três ao mesmo número, como na
`1.0.0-rc.0` (o changeset `major` nos três, no modo pre) e na `1.0.0`. Quando um pacote sai sozinho, como
uma 1.0.1 só da CLI, os outros dois não têm essa versão, e a instalação cai antes de qualquer conferência.
Esse candidato fica conferido pelo `--tarballs`, antes de publicar: o publicar só envia os bytes que o
preparar validou.

No CI, o job "Smoke MCP → sandbox real" roda o mesmo script no disparo manual do workflow (Actions → CI →
Run workflow). Sem a entrada `versao`, ele usa o preparar do commit; com ela, a versão do npm.

Antes de disparar o job sem `versao` no commit da versão, rode à mão o comando com `--tarballs` e a pasta do
passo 3. É o mesmo caminho de instalação que o job vai seguir, e um defeito nele aparece antes do disparo.
Depois do passo 4, o comando com `--versao` confere a versão que saiu no npm, à mão ou pelo disparo com
`versao`. No disparo, o resumo do job registra o desfecho: pulado, aprovado ou reprovado (com o candidato e
as versões instaladas) ou não concluído.

## Recuperação

Versão publicada no npm não muda nem é apagada (COMPATIBILITY.md, "Manutenção"). Nada aqui usa o
`npm unpublish`.

- **A publicação parou no meio** (o SDK saiu, a CLI não): corrija a causa (login, 2FA, rede) e rode o
  `pnpm release:publicar <pasta>` de novo, com a mesma pasta. Ele pula o que já está no registro igual
  ao validado e continua do pacote que faltou.
- **O npm demorou ou deu 409** ("Cannot publish over previously staged version"): a versão está na
  janela de processamento do npm. Não publique de novo. Espere `npm view @botozap/<pacote>@<versão>
  version` responder e rode o publicar de novo: ele pula o que já saiu. O publicar espera até 20 minutos
  e, se a versão não aparecer, para dizendo isso.
- **Perdeu a pasta do preparar:** rode o preparar de novo no mesmo commit. Ele constrói do zero, o
  `pnpm pack` dá o mesmo tarball byte a byte, e o publicar pula o que já saiu.
- **O publicar recusou uma versão que já está no registro com outros bytes:** nada saiu, porque a recusa
  vem antes da confirmação. Acrescente um changeset do pacote, faça o PR de versão e prepare de novo.
- **A versão saiu com defeito:** publique uma versão corretiva pelo roteiro, com um changeset patch (ou o
  rc seguinte), e marque a versão com defeito:

  ```sh
  npm deprecate @botozap/<pacote>@<versão> "Use a <versão corretiva>: <o defeito, em uma frase>"
  ```

- **A `latest` ficou na versão errada** (por exemplo, um rc publicado fora deste fluxo com `--tag
  latest`): aponte as dist-tags de volta. Enquanto uma versão que já está no registro não tiver a
  dist-tag do canal, o publicar não segue.

  ```sh
  npm dist-tag add @botozap/<pacote>@<última estável> latest
  npm dist-tag add @botozap/<pacote>@<rc> next
  ```

- **A `next` aponta para uma candidata velha:** o publicar avisa quando a `next` fica atrás da `latest`.
  Tire a dist-tag até o próximo rc, que a põe de volta:

  ```sh
  npm dist-tag rm @botozap/<pacote> next
  ```

Depois de qualquer ajuste de dist-tag, confira com `npm view @botozap/<pacote> dist-tags` e registre na
issue da release o que mudou e por quê.
