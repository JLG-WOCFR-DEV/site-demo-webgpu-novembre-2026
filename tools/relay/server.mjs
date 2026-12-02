// Relais personnel P13. Monter /sync/ sous la même origine HTTPS que Carnet.
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { createHash, timingSafeEqual } from "node:crypto";
import { pathToFileURL } from "node:url";

const hash = (bytes) => createHash("sha256").update(bytes).digest();
const hex = /^[0-9a-f]{64}$/;
const pathPattern =
  /^(?:(?:archive|log|meta|snap)\/[a-f0-9]{32}\/[a-f0-9]{16}|(?:media|share)\/[a-f0-9]{32}|(?:keyparams|keybox)\/[a-f0-9]{16})$/;
const maxBytes = 64 * 1024 * 1024;
const fail = (status) => {
  throw Object.assign(new Error(), { status });
};
async function body(req, limit) {
  const size = Number(req.headers["content-length"]);
  if (!Number.isSafeInteger(size) || size < 0 || size > limit) fail(413);
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > limit) fail(413);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function relay(filename, provision) {
  if (!hex.test(provision))
    throw Error("CARNET_RELAY_CREATE doit contenir 32 octets en hexadécimal.");
  const db = new DatabaseSync(filename);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
    CREATE TABLE IF NOT EXISTS books(id TEXT PRIMARY KEY, data BLOB, box BLOB, admin BLOB);
    CREATE TABLE IF NOT EXISTS objects(book TEXT, path TEXT, bytes BLOB NOT NULL, deleted INTEGER, PRIMARY KEY(book,path));
    CREATE TABLE IF NOT EXISTS journal_migrations(book TEXT PRIMARY KEY);`);
  const migrated = db.prepare("SELECT 1 FROM journal_migrations WHERE book=?");
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    try {
      const url = new URL(req.url, "http://localhost");
      const route = /^\/sync\/([a-f0-9]{32})(?:\/(.*))?$/.exec(url.pathname);
      if (!route) fail(404);
      const [, id, key = ""] = route;
      const token = req.headers.authorization?.match(
        /^Bearer ([0-9a-f]{64})$/,
      )?.[1];
      const digest = token && hash(Buffer.from(token, "hex"));
      const same = (v) => digest && v && timingSafeEqual(v, digest);
      const control = key === "" && ["POST", "PATCH"].includes(req.method);
      const migration = key === "transport";
      if (req.method === "PUT") {
        if (!pathPattern.test(key)) fail(400);
        const owner = db
          .prepare("SELECT data,admin FROM books WHERE id=?")
          .get(id);
        if (!same(owner?.data) && !same(owner?.admin)) fail(403);
      }
      let payload = null;
      if (migration && req.method === "POST") await body(req, 0);
      else if (control || req.method === "PUT") payload = await body(req, control ? 8192 : maxBytes);
      // Aucun await entre la vérification des jetons et la fin de la transaction.
      db.exec("BEGIN IMMEDIATE");
      try {
        const book = db.prepare("SELECT * FROM books WHERE id=?").get(id);
        const admin = same(book?.admin);
        const writer = same(book?.data);
        let status = 200,
          result;
        if (control) {
          if (req.method === "POST") {
            if (!same(hash(Buffer.from(provision, "hex")))) fail(403);
            if (book) fail(409);
          } else if (!admin) fail(403);
          let v;
          try {
            v = JSON.parse(payload);
          } catch {
            fail(400);
          }
          if (
            !v ||
            ![v.data, v.box, v.admin].every(
              (x) => typeof x === "string" && hex.test(x),
            )
          )
            fail(400);
          db.prepare("INSERT OR REPLACE INTO books VALUES(?,?,?,?)").run(
            id,
            ...[v.data, v.box, v.admin].map((s) => Buffer.from(s, "hex")),
          );
          if (req.method === "POST") {
            for (const [prefix, field] of [
              ["keyparams", "params"],
              ["keybox", "keybox"],
            ]) {
              if (
                typeof v[field] !== "string" ||
                !/^(?:[a-f0-9]{2})+$/.test(v[field])
              )
                fail(400);
              db.prepare("INSERT INTO objects VALUES(?,?,?,NULL)").run(
                id,
                prefix + "/0000000000000001",
                Buffer.from(v[field], "hex"),
              );
            }
          }
          status = 204;
        } else if (migration) {
          if (!book) fail(404);
          if (req.method === "GET") {
            if (!writer && !admin) fail(403);
            if (!migrated.get(id)) fail(404);
          } else if (req.method === "POST") {
            if (!admin) fail(403);
            db.prepare("INSERT OR IGNORE INTO journal_migrations VALUES(?)").run(id);
          } else fail(405);
          status = 204;
        } else {
          if (!book) fail(404);
          const prefix = url.searchParams.get("prefix");
          const list = key === "" && req.method === "GET" && prefix !== null;
          if (!list && !pathPattern.test(key)) fail(400);
          const resource = list ? prefix : key;
          const read = req.method === "GET";
          if (
            !(
              writer ||
              admin ||
              (read &&
                ((!list && resource.startsWith("share/")) ||
                  resource.startsWith("keyparams/") ||
                  (resource.startsWith("keybox/") && same(book.box))))
            )
          )
            fail(403);
          // La barrière et les écritures concurrentes d'archives partagent cette transaction.
          if (!read && key.startsWith("archive/") && migrated.get(id)) fail(409);
          if (list) {
            if (
              !/^(?:(?:keyparams|keybox|media)\/|(?:archive|log|meta|snap)\/(?:[a-f0-9]{32}\/)?$)$/.test(
                prefix,
              )
            )
              fail(400);
            const after = url.searchParams.get("after") || "";
            const rows = db
              .prepare(
                `WITH names AS (SELECT substr(path, length(?) + 1) AS rest FROM objects WHERE book=? AND path GLOB ? AND deleted IS NULL)
              SELECT DISTINCT CASE WHEN instr(rest,'/')>0 THEN substr(rest,1,instr(rest,'/')-1) ELSE rest END AS name FROM names WHERE name>? ORDER BY name LIMIT 256`,
              )
              .all(prefix, id, prefix + "*", after);
            res.setHeader("Content-Type", "application/json");
            result = JSON.stringify(rows.map((r) => r.name));
          } else if (read) {
            const row = db
              .prepare(
                "SELECT bytes FROM objects WHERE book=? AND path=? AND deleted IS NULL",
              )
              .get(id, key);
            if (!row) fail(404);
            result = Buffer.from(row.bytes);
          } else if (req.method === "PUT") {
            if (/^key(?:params|box)\//.test(key) && !admin) fail(403);
            if (req.headers["if-none-match"] !== "*") fail(428);
            const row = db
              .prepare(
                "SELECT bytes,deleted FROM objects WHERE book=? AND path=?",
              )
              .get(id, key);
            if (row) {
              status = 412;
              if (row.deleted === null) result = Buffer.from(row.bytes);
            } else {
              const used = db
                .prepare(
                  "SELECT coalesce(sum(length(bytes)),0) AS size FROM objects WHERE book=?",
                )
                .get(id).size;
              if (used + payload.length > 512 * 1024 * 1024) fail(507);
              db.prepare("INSERT INTO objects VALUES(?,?,?,NULL)").run(
                id,
                key,
                payload,
              );
              if (key.startsWith("archive/")) {
                const prefix = key.slice(0, key.lastIndexOf("/") + 1);
                db.prepare(
                  "UPDATE objects SET deleted=unixepoch() WHERE book=? AND path GLOB ? AND path<? AND deleted IS NULL",
                ).run(id, prefix + "*", key);
              }
              status = 201;
            }
          } else if (req.method === "DELETE" && !key.startsWith("key")) {
            db.prepare(
              "UPDATE objects SET deleted=unixepoch() WHERE book=? AND path=? AND deleted IS NULL",
            ).run(id, key);
            status = 204;
          } else if (
            req.method === "POST" &&
            admin &&
            url.searchParams.has("restore")
          ) {
            db.prepare(
              "UPDATE objects SET deleted=NULL WHERE book=? AND path=? AND deleted>unixepoch()-2592000",
            ).run(id, key);
            status = 204;
          } else fail(405);
        }
        db.exec("COMMIT");
        res.writeHead(status).end(result);
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    } catch (e) {
      res.writeHead(e.status || 500).end();
    }
  });
  const clean = setInterval(
    () =>
      db
        .prepare("DELETE FROM objects WHERE deleted<=unixepoch()-2592000")
        .run(),
    3600000,
  );
  clean.unref();
  server.on("close", () => {
    clearInterval(clean);
    db.close();
  });
  return server;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  relay(
    process.argv[2] || "relay.sqlite3",
    process.env.CARNET_RELAY_CREATE,
  ).listen(Number(process.env.PORT || 8787), "127.0.0.1");
