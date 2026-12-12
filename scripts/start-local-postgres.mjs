import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const localAppData = process.env.LOCALAPPDATA;
if (!localAppData) {
  throw new Error('LOCALAPPDATA environment variable is required');
}

const pgPkgEntry = path.join(
  localAppData,
  'kirana-erp-pg',
  'node_modules',
  'embedded-postgres',
  'dist',
  'index.js',
);

if (!fs.existsSync(pgPkgEntry)) {
  throw new Error(
    `embedded-postgres not found at ${pgPkgEntry}. Install it first with: npm install --prefix "%LOCALAPPDATA%\\kirana-erp-pg" embedded-postgres@16.16.0-beta.19`,
  );
}

const { default: EmbeddedPostgres } = await import(
  pathToFileURL(pgPkgEntry).href
);

const databaseDir = path.join(localAppData, 'kirana-erp-pgdata');
const port = Number(process.env.POSTGRES_PORT ?? 5432);
const user = process.env.POSTGRES_USER ?? 'kirana';
const password = process.env.POSTGRES_PASSWORD ?? 'kirana_dev_pass';
const dbName = process.env.POSTGRES_DB ?? 'kirana_erp';

const pg = new EmbeddedPostgres({
  databaseDir,
  port,
  user,
  password,
  authMethod: 'scram-sha-256',
  persistent: true,
  initdbFlags: ['--encoding=UTF8', '--no-locale'],
});

if (!fs.existsSync(path.join(databaseDir, 'PG_VERSION'))) {
  console.log(`Initializing PostgreSQL 16 cluster at ${databaseDir}...`);
  await pg.initialise();
}

console.log(`Starting PostgreSQL 16 on 127.0.0.1:${port}...`);
await pg.start();

const client = pg.getPgClient('postgres', '127.0.0.1');
await client.connect();
const exists = await client.query(
  'SELECT 1 FROM pg_database WHERE datname = $1',
  [dbName],
);
if (exists.rowCount === 0) {
  console.log(`Creating database "${dbName}"...`);
  await pg.createDatabase(dbName);
}
await client.end();

console.log(
  `PostgreSQL 16 ready: postgresql://${user}:***@127.0.0.1:${port}/${dbName}`,
);

let stopping = false;
async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  console.log(`Stopping PostgreSQL 16 (${signal})...`);
  try {
    await pg.stop();
  } finally {
    process.exit(0);
  }
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
setInterval(() => {}, 60_000);
