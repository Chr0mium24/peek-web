import { networkInterfaces } from "node:os";

export function lanUrls(port: number) {
  const urls = new Set<string>([`http://localhost:${port}`]);

  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && !entry.internal) {
        urls.add(`http://${entry.address}:${port}`);
      }
    }
  }

  return Array.from(urls);
}

