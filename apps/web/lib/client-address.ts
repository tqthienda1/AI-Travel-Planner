import { isIP } from "node:net";

function normalize(value: string | undefined) {
  if (!value) return;
  const ip = value.trim();
  if (ip.startsWith("::ffff:") && isIP(ip.slice(7)) === 4) return ip.slice(7);
  return isIP(ip) ? ip : undefined;
}

// Only a configured last hop may supply the rightmost forwarded address.
export function clientAddress(
  socketIp: string | undefined,
  forwarded: string | string[] | undefined,
  trustedEdge?: string,
) {
  const peer = normalize(socketIp);
  if (!peer || peer !== normalize(trustedEdge)) return peer;
  const header = Array.isArray(forwarded) ? forwarded.at(-1) : forwarded;
  return normalize(header?.split(",").at(-1)) ?? peer;
}
