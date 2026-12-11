import { AjvJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/ajv";
import type {
  JsonSchemaType,
  JsonSchemaValidator,
  jsonSchemaValidator,
} from "@modelcontextprotocol/sdk/validation";

/**
 * Validador de saída para o `Client` de teste que compila o schema só quando a
 * ferramenta é chamada.
 *
 * O `Client.listTools()` do SDK compila na hora um validador AJV para cada
 * `outputSchema` do catálogo: com mais de 300 ferramentas, cada listagem custa
 * centenas de milissegundos de CPU no cliente, e o servidor responde em
 * dezenas. Aqui o `callTool` segue validando o `structuredContent` contra o
 * `outputSchema` com o mesmo AJV do SDK; só deixam de ser compilados os
 * schemas das ferramentas que o teste lista e não chama. Quem confere que
 * todo `outputSchema` do catálogo compila são os testes que listam com o
 * validador padrão (`ui-domain`, `agent-inbox-contract`).
 */
export function validadorSobDemanda(): jsonSchemaValidator {
  const ajv = new AjvJsonSchemaValidator();
  return {
    getValidator<T>(schema: JsonSchemaType): JsonSchemaValidator<T> {
      let validar: JsonSchemaValidator<T> | undefined;
      return (input) => {
        validar ??= ajv.getValidator<T>(schema);
        return validar(input);
      };
    },
  };
}
