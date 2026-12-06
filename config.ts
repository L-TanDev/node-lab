export interface AppConfig {
  port: number;
  maxBodyBytes: number;
  requestTimeoutMs: number;
  headersTimeoutMs: number;
  databaseUrl: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsedPort = Number(env.PORT);
  const port =
    Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535
      ? parsedPort
      : 3000;

  return {
    port,
    maxBodyBytes: 1024 * 100,
    requestTimeoutMs: 10_000,
    headersTimeoutMs: 5_000,
    databaseUrl:
      env.DATABASE_URL ??
      'postgresql://app_user:app_password@127.0.0.1:5432/node_lab_db',
  };
}