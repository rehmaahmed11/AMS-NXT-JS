import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const databaseName = "ams-nxt-js";
const configPath = path.resolve("wrangler.toml");
const placeholder = "REPLACE_WITH_D1_DATABASE_ID";

function runWrangler(args) {
  return execFileSync("npx", ["wrangler", ...args], {
    encoding: "utf8",
    stdio: ["inherit", "pipe", "inherit"],
  });
}

let output;
try {
  output = runWrangler(["d1", "create", databaseName]);
} catch (error) {
  console.error("\nD1 creation failed. If the database already exists, copy its UUID from Cloudflare dashboard into wrangler.toml.");
  throw error;
}

let databaseId;
try {
  const created = JSON.parse(output);
  databaseId = created.uuid ?? created.database_id ?? created.result?.uuid ?? created.result?.database_id;
} catch {
  const match = output.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  databaseId = match?.[0];
}

if (!databaseId) {
  throw new Error(`Could not read the D1 database UUID from Wrangler output. Set database_id in ${configPath} manually.`);
}

let config = fs.readFileSync(configPath, "utf8");
if (!config.includes("[[d1_databases]]")) {
  config += `\n[[d1_databases]]\nbinding = "DB"\ndatabase_name = "${databaseName}"\ndatabase_id = "${databaseId}"\nmigrations_dir = "prisma/d1"\n`;
} else if (config.includes(placeholder)) {
  config = config.replace(placeholder, databaseId);
} else {
  config = config.replace(/(database_id\s*=\s*")[^"]+(")/, `$1${databaseId}$2`);
}

fs.writeFileSync(configPath, config);
console.log(`Configured D1 database ${databaseName} (${databaseId}) in wrangler.toml.`);

execFileSync("npx", ["wrangler", "d1", "migrations", "apply", databaseName, "--remote"], {
  stdio: "inherit",
});

console.log("D1 schema applied. Run npm run deploy:cf to deploy the Worker.");
