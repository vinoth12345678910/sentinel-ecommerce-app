// @ts-check
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import './payments.js';
import { openDb } from './db.js';
import { seed } from './seed.js';

const { port, dbPath } = loadConfig();
const db = openDb(dbPath);
seed(db);
createApp(db).listen(port, () => {
  console.log(`Listening on port ${port}`);
});
