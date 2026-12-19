// @ts-check
/**
 * Read configuration from the environment, with defaults.
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {{ port: number, dbPath: string }}
 */
export function loadConfig(env = process.env) {
  const port = env.PORT === undefined || env.PORT === '' ? 3000 : Number(env.PORT);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid PORT: ${env.PORT}`);
  }
  return { port, dbPath: env.DB_PATH || './data/shop.db' };
}
