import { describe, expect, test } from "vitest";
import { gifHeader, gradientPng, jpegHeader, webpLosslessHeader } from "@/testing/images";
import { fetchPublicBytes, isPublicAddress, PublicFetchError } from "../fetch-public";
import { sniffImage } from "../sniff";

describe("image sniffing (type and size from the bytes)", () => {
  test("PNG, JPEG, GIF and WebP with their sizes", () => {
    expect(sniffImage(gradientPng(480, 300))).toEqual({ mimeType: "image/png", width: 480, height: 300 });
    expect(sniffImage(jpegHeader(1024, 768))).toEqual({ mimeType: "image/jpeg", width: 1024, height: 768 });
    expect(sniffImage(gifHeader(32, 16))).toEqual({ mimeType: "image/gif", width: 32, height: 16 });
    expect(sniffImage(webpLosslessHeader(640, 480))).toEqual({ mimeType: "image/webp", width: 640, height: 480 });
  });

  test("refuses SVG, HEIC, HTML and truncated files", () => {
    expect(sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).toBeNull();
    expect(sniffImage(Buffer.from("\0\0\0\x18ftypheic\0\0\0\0mif1heic"))).toBeNull();
    expect(sniffImage(Buffer.from("<html><body>hi</body></html>"))).toBeNull();
    expect(sniffImage(gradientPng().subarray(0, 10))).toBeNull();
  });
});

describe("SSRF guard", () => {
  test("public and non-public addresses", () => {
    for (const address of ["8.8.8.8", "151.101.1.140", "2606:4700::1111"]) expect(isPublicAddress(address)).toBe(true);
    for (const address of ["127.0.0.1", "10.1.2.3", "172.20.0.5", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "not-an-ip"]) {
      expect(isPublicAddress(address), address).toBe(false);
    }
  });

  test("refuses http, credentials and private IP literals before any request", async () => {
    await expect(fetchPublicBytes("http://example.com/a.png", { maxBytes: 100 })).rejects.toThrow(/Only https/);
    await expect(fetchPublicBytes("https://user:pw@example.com/a.png", { maxBytes: 100 })).rejects.toThrow(PublicFetchError);
    await expect(fetchPublicBytes("https://169.254.169.254/latest/meta-data", { maxBytes: 100 })).rejects.toThrow(/isn't public/);
    await expect(fetchPublicBytes("https://[::1]/x", { maxBytes: 100 })).rejects.toThrow(/isn't public/);
  });

  test("checks the address the name resolves to when connecting (DNS rebinding)", async () => {
    const toPrivate = (_host: string, _options: unknown, callback: (error: null, addresses: { address: string; family: number }[]) => void) => callback(null, [{ address: "10.0.0.7", family: 4 }]);
    await expect(fetchPublicBytes("https://images.example.com/a.png", { maxBytes: 100, lookup: toPrivate })).rejects.toThrow(/isn't public/);
    const mixed = (_host: string, _options: unknown, callback: (error: null, addresses: { address: string; family: number }[]) => void) =>
      callback(null, [{ address: "93.184.216.34", family: 4 }, { address: "127.0.0.1", family: 4 }]);
    await expect(fetchPublicBytes("https://images.example.com/a.png", { maxBytes: 100, lookup: mixed })).rejects.toThrow(/isn't public/);
  });
});
