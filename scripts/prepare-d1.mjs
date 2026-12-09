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

function readConfig() {
  return fs.readFileSync(configPath, "utf8");
}

function writeDatabaseId(databaseId) {
  const config = readConfig();
  const nextConfig = config.includes(placeholder)
    ? config.replace(placeholder, databaseId)
    : config.replace(/(database_id\s*=\s*")[^"]+(")/, `$1${databaseId}$2`);

  if (nextConfig === config) {
    throw new Error(`Could not update database_id in ${configPath}.`);
  }

  fs.writeFileSync(configPath, nextConfig);
}

function findDatabaseId() {
  const output = runWrangler(["d1", "list", "--json"]);
  const databases = JSON.parse(output);

  if (!Array.isArray(databases)) {
    throw new Error("Unexpected response from `wrangler d1 list --json`.");
  }

  return databases.find((database) => database.name === databaseName)?.uuid ?? null;
}

function createDatabase() {
  const output = runWrangler(["d1", "create", databaseName]);
  const databaseId = output.match(uuidPattern)?.[0];

  if (!databaseId) {
    throw new Error(`Wrangler created ${databaseName}, but its database UUID was not present in the output.`);
  }

  return databaseId;
}

function applyMigrations() {
  runWrangler(["d1", "migrations", "apply", databaseName, "--remote"]);
}

const config = readConfig();
if (!config.includes(placeholder)) {
  console.log("Cloudflare D1 database ID is already configured.");
  process.exit(0);
}

const configuredId = process.env.D1_DATABASE_ID?.trim();
if (configuredId) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(configuredId)) {
    throw new Error("D1_DATABASE_ID must be a valid D1 database UUID.");
  }

  writeDatabaseId(configuredId);
  console.log(`Configured Cloudflare D1 database ${databaseName} from D1_DATABASE_ID.`);
  if (process.env.D1_SKIP_MIGRATIONS !== "1") {
    applyMigrations();
  } else {
    console.log("Skipping remote D1 migrations because D1_SKIP_MIGRATIONS=1.");
  }
  process.exit(0);
}

const isWorkersBuild = process.env.WORKERS_CI === "1";
const hasApiToken = Boolean(process.env.CLOUDFLARE_API_TOKEN);
if (!isWorkersBuild && !hasApiToken) {
  console.log("Cloudflare credentials are not available; leaving the D1 database ID placeholder unchanged.");
  process.exit(0);
}

try {
  const databaseId = findDatabaseId() ?? createDatabase();
  writeDatabaseId(databaseId);
  console.log(`Configured Cloudflare D1 database ${databaseName} (${databaseId}).`);
  applyMigrations();
} catch (error) {
  console.error("\nCould not prepare Cloudflare D1 for this build.");
  console.error("Grant the Workers Builds API token D1 edit permission, or create the database once and set D1_DATABASE_ID in the build variables.");
  console.error("The build cannot deploy a D1 binding while wrangler.toml contains REPLACE_WITH_D1_DATABASE_ID.\n");
  throw error;
}
