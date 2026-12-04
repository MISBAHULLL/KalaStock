const fs = require("node:fs");
const path = require("node:path");
const { buildOpenApiDocument, serializeToYaml } = require("../dist/index.js");

const outputPath = path.resolve(__dirname, "..", "openapi.yaml");
const header =
  "# GENERATED FILE — DO NOT EDIT MANUALLY.\n# Run `pnpm --filter @kalastock/contracts openapi:generate` to regenerate.\n";
const generatedYaml = `${header}${serializeToYaml(buildOpenApiDocument())}\n`;

const isCheckMode = process.argv.includes("--check");

if (isCheckMode) {
  if (!fs.existsSync(outputPath)) {
    console.error("openapi.yaml belum ada. Jalankan `pnpm --filter @kalastock/contracts openapi:generate`.");
    process.exit(1);
  }
  const existing = fs.readFileSync(outputPath, "utf8");
  if (existing !== generatedYaml) {
    console.error("openapi.yaml tidak sinkron dengan @kalastock/contracts. Jalankan `openapi:generate`.");
    process.exit(1);
  }
  console.log("openapi.yaml sinkron dengan @kalastock/contracts.");
  process.exit(0);
}

fs.writeFileSync(outputPath, generatedYaml, "utf8");
console.log(`Generated ${outputPath}`);
