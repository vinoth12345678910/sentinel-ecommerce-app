// @ts-check
import { createApp } from './app.js';
import { loadConfig } from './config.js';

const { port } = loadConfig();
createApp().listen(port, () => {
  console.log(`Listening on port ${port}`);
});
