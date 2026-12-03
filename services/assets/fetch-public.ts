import "server-only";
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { request } from "node:https";
import { BlockList, isIP } from "node:net";

/*
 * Fetches an image from the public internet for the Openverse import (plan §9, SSRF guard):
 * - https only, at most 3 redirects, each re-checked;
 * - the address is checked AT CONNECT TIME (a custom DNS lookup), so a name can't resolve to a private address after
 *   the check (DNS rebinding): loopback, private, link-local (incl. cloud metadata 169.254.169.254), carrier-grade
 *   NAT, multicast, documentation and reserved ranges, in IPv4 and IPv6 (incl. IPv4-mapped);
 * - a size cap while streaming and an overall timeout.
 */
const BLOCKED = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) BLOCKED.addSubnet(network, prefix, "ipv4");
for (const [network, prefix] of [["::", 128], ["::1", 128], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8], ["2001:db8::", 32], ["64:ff9b::", 96], ["100::", 64]] as const) {
  BLOCKED.addSubnet(network, prefix, "ipv6");
}

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !BLOCKED.check(address, "ipv4");
  if (family === 6) {
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
    if (mapped) return !BLOCKED.check(mapped[1], "ipv4");
    return !BLOCKED.check(address, "ipv6");
  }
  return false;
}

export class PublicFetchError extends Error {}

type Lookup = (hostname: string, options: { all: true }, callback: (error: NodeJS.ErrnoException | null, addresses: LookupAddress[]) => void) => void;

export type FetchPublicOptions = { maxBytes: number; timeoutMs?: number; maxRedirects?: number; lookup?: Lookup };

/** The bytes at `url`, or a PublicFetchError saying why not. */
export async function fetchPublicBytes(url: string, options: FetchPublicOptions): Promise<Buffer> {
  const lookup = options.lookup ?? (dnsLookup as unknown as Lookup);
  const deadline = Date.now() + (options.timeoutMs ?? 10_000);
  let current = url;
  for (let hop = 0; hop <= (options.maxRedirects ?? 3); hop++) {
    const target = new URL(current);
    if (target.protocol !== "https:") throw new PublicFetchError("Only https images can be imported.");
    if (target.username || target.password) throw new PublicFetchError("The image address isn't allowed.");
    if (isIP(target.hostname.replace(/^\[|\]$/g, "")) && !isPublicAddress(target.hostname.replace(/^\[|\]$/g, ""))) throw new PublicFetchError("The image address isn't public.");
    const result = await new Promise<{ redirect: string } | { bytes: Buffer }>((resolve, reject) => {
      const req = request(
        target,
        {
          method: "GET",
          headers: { Accept: "image/*", "User-Agent": "AI-Presentation-Builder/1.0 (document image import)" },
          timeout: Math.max(1, deadline - Date.now()),
          // Checked when connecting: every address the name resolves to must be public.
          lookup: (hostname, _options, callback) => {
            lookup(hostname, { all: true }, (error, addresses) => {
              if (error) return callback(error, "", 4);
              const address = addresses.find((candidate) => isPublicAddress(candidate.address));
              if (!address || addresses.some((candidate) => !isPublicAddress(candidate.address))) {
                return callback(new PublicFetchError("The image address isn't public."), "", 4);
              }
              callback(null, address.address, address.family);
            });
          },
        },
        (response) => {
          const status = response.statusCode ?? 0;
          if (status >= 300 && status < 400 && response.headers.location) {
            response.resume();
            return resolve({ redirect: new URL(response.headers.location, target).toString() });
          }
          if (status !== 200) {
            response.resume();
            return reject(new PublicFetchError(`The image couldn't be downloaded (HTTP ${status}).`));
          }
          const declared = Number(response.headers["content-length"] ?? 0);
          if (declared > options.maxBytes) {
            response.destroy();
            return reject(new PublicFetchError("The image is too large."));
          }
          const chunks: Buffer[] = [];
          let size = 0;
          response.on("data", (chunk: Buffer) => {
            size += chunk.length;
            if (size > options.maxBytes) {
              response.destroy();
              reject(new PublicFetchError("The image is too large."));
            } else chunks.push(chunk);
          });
          response.on("end", () => resolve({ bytes: Buffer.concat(chunks) }));
          response.on("error", reject);
        },
      );
      req.on("timeout", () => req.destroy(new PublicFetchError("The image took too long to download.")));
      req.on("error", (error) => reject(error instanceof PublicFetchError ? error : new PublicFetchError(`The image couldn't be downloaded (${(error as NodeJS.ErrnoException).code ?? error.message}).`)));
      req.end();
    });
    if ("bytes" in result) return result.bytes;
    current = result.redirect;
  }
  throw new PublicFetchError("The image address redirects too many times.");
}
