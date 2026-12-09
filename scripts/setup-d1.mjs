import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const databaseName = "ams-nxt-js";
const configPath = path.resolve("wrangler.toml");
const placeholder = "REPLACE_WITH_D1_DATABASE_ID";
const uuidPattern = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const wranglerBin = path.resolve("node_modules/.bin/wrangler");

function runWrangler(args) {
  return execFileSync(wranglerBin, args, {
    encoding: "utf8",
    stdio: ["inherit", "pipe", "inherit"],
  });
}

let databaseId;
try {
  const databases = JSON.parse(runWrangler(["d1", "list", "--json"]));
  databaseId = databases.find((database) => database.name === databaseName)?.uuid;
} catch (error) {
  console.error("\nCould not list D1 databases. Authenticate Wrangler and grant the token D1 access, then retry.");
  throw error;
}

if (!databaseId) {
  const output = runWrangler(["d1", "create", databaseName]);
  databaseId = output.match(uuidPattern)?.[0];
}

if (!databaseId) {
  throw new Error(`Could not determine the D1 database UUID for ${databaseName}.`);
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

execFileSync(wranglerBin, ["d1", "migrations", "apply", databaseName, "--remote"], {
  stdio: "inherit",
});

console.log("D1 schema applied. Run npm run deploy:cf to deploy the Worker.");
