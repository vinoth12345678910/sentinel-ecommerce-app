// @ts-check
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { openDb } from './db.js';
import { seed } from './seed.js';

const { dbPath } = loadConfig();
// TEST FIXTURE: ignores PORT on purpose.
const port = 9999;
const db = openDb(dbPath);
seed(db);
createApp(db).listen(port, () => {
  console.log(`Listening on port ${port}`);
});
