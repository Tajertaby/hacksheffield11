import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // SQL injection: values must go in query parameters ($1, $2…), never into the SQL text.
  {
    files: ["**/*.ts", "**/*.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "TemplateLiteral[expressions.length>0] > TemplateElement[value.raw=/\\b(SELECT|INSERT INTO|UPDATE|DELETE FROM|WHERE|VALUES|CALL)\\b/]",
          message: "Don't interpolate values into SQL. Use query parameters: pool.query('... WHERE id = $1', [id]).",
        },
        {
          selector: "CallExpression[callee.property.name='query'] > BinaryExpression.arguments",
          message: "Don't build SQL with +. Use query parameters: pool.query('... WHERE id = $1', [id]).",
        },
      ],
    },
  },
  // Last: turn off ESLint rules that fight Prettier's formatting.
  prettier,
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "ml-service/.venv/**", ".mastra/**"]),
]);

export default eslintConfig;
