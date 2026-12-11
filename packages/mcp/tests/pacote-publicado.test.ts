import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

/** O que vai no tarball do npm: o CHANGELOG acompanha cada versão, como no SDK. */
it("o pacote publicado leva README, CHANGELOG e LICENSE", () => {
  const root = new URL("../", import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL("package.json", root), "utf8")) as { files: string[] };
  for (const file of ["README.md", "CHANGELOG.md", "LICENSE"]) {
    expect(manifest.files).toContain(file);
    expect(existsSync(new URL(file, root))).toBe(true);
  }
});
