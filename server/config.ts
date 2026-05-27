import { join, normalize } from "node:path";

export const port = Number(Bun.env.PORT ?? 3001);
export const defaultCity = Bun.env.PEEK_CITY ?? "Shanghai";
export const distRoot = normalize(join(import.meta.dir, "..", "dist"));
export const dataRoot = normalize(join(import.meta.dir, "..", ".peek-data"));
export const databasePath = normalize(Bun.env.PEEK_DB ?? join(dataRoot, "peek.sqlite"));
