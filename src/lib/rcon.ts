import { Rcon } from "rcon-client";
import { RCON_CONFIG } from "./catalog";
import type { ServerId } from "./catalog-types";

/**
 * RCON is server-only. Connection details come from env variables and never leave this module.
 * Errors are split in two phases because it matters for safety:
 *  - RconConnectError: nothing was sent – safe to retry.
 *  - RconSendError:    the command may or may not have run – outcome is AMBIGUOUS, never auto-retried.
 */
export class RconConnectError extends Error {}
export class RconSendError extends Error {}

export interface RconSession {
  send(command: string): Promise<string>;
  close(): Promise<void>;
}
export type RconConnector = (server: ServerId) => Promise<RconSession>;

export function rconEndpoint(server: ServerId): { host: string; port: number; password: string } | null {
  const cfg = RCON_CONFIG[server];
  const host = process.env[cfg.hostEnv]?.trim();
  const password = process.env[cfg.passwordEnv];
  const port = Number(process.env[cfg.portEnv] || cfg.defaultPort);
  if (!host || !password || !Number.isInteger(port) || port < 1 || port > 65535) return null;
  return { host, port, password };
}

export const defaultConnector: RconConnector = async (server) => {
  const ep = rconEndpoint(server);
  if (!ep) throw new RconConnectError(`RCON for ${server} is not configured`);
  const client = new Rcon({ host: ep.host, port: ep.port, password: ep.password, timeout: 8_000 });
  (client as unknown as NodeJS.EventEmitter).on("error", () => undefined); // surfaced through send()/connect() rejections
  try {
    await client.connect();
  } catch {
    throw new RconConnectError(`Could not connect to ${server} RCON`);
  }
  return {
    async send(command: string) {
      try {
        return await client.send(command);
      } catch {
        throw new RconSendError(`RCON send to ${server} failed after the command was written`);
      }
    },
    async close() {
      await client.end().catch(() => undefined);
    },
  };
};
