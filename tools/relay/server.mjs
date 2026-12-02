// Relais personnel P13. Monter /sync/ sous la même origine HTTPS que Carnet.
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { createHash, timingSafeEqual } from "node:crypto";
import { pathToFileURL } from "node:url";

const hash = (bytes) => createHash("sha256").update(bytes).digest();
const hex = /^[0-9a-f]{64}$/;
const pathPattern =
  /^(?:(?:archive|log|meta|snap)\/[a-f0-9]{32}\/[a-f0-9]{16}|(?:media|share)\/[a-f0-9]{32}|(?:keyparams|keybox)\/[a-f0-9]{16})$/;
const journalPath = /^(log|meta|snap)\/[a-f0-9]{32}\/[a-f0-9]{16}$/;
const streamId = /^[a-f0-9]{32}$/;
const sequence = /^[a-f0-9]{16}$/;
const snapshotName = /^[a-f0-9]{32}\/[a-f0-9]{16}$/;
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

const initialRotation = { generation: "0000000000000001", version: 1, phase: "ready", snapshot: null };
const pairingPath = /^pair\/([0-9a-f]{32})(?:\/(claim|answer))?$/;
const pairingLifetime = 5 * 60 * 1000;

function parseJson(bytes) {
  try { return JSON.parse(bytes); }
  catch { fail(400); }
}

/** Boîte aux lettres courte, distincte du journal et réservée à un seul demandeur. */
function pairDevice(db, id, mailbox, action, method, writer, same, rotation, payload) {
  if (rotation.phase !== "ready") fail(409);
  const now = Date.now();
  if (method === "POST" && !action) {
    if (!writer) fail(403);
    const offer = parseJson(payload);
    if (offer?.generation !== rotation.generation) fail(409);
    if (typeof offer.invite !== "string" || !hex.test(offer.invite)) fail(400);
    db.prepare("DELETE FROM pairings WHERE expires<=?").run(now);
    if (db.prepare("SELECT count(*) AS total FROM pairings WHERE book=?").get(id).total >= 8) fail(429);
    const expires = now + pairingLifetime;
    if (!db.prepare("INSERT OR IGNORE INTO pairings(book,mailbox,generation,expires,invite) VALUES(?,?,?,?,?)")
      .run(id, mailbox, rotation.generation, expires, Buffer.from(offer.invite, "hex")).changes) fail(409);
    return { remaining: pairingLifetime };
  }

  const record = db.prepare("SELECT * FROM pairings WHERE book=? AND mailbox=? AND generation=? AND expires>?")
    .get(id, mailbox, rotation.generation, now);
  if (!record) fail(404);
  if (method === "POST" && action === "claim") {
    if (!same(record.invite)) fail(403);
    const claim = parseJson(payload);
    if (![claim?.peer, claim?.pickup].every(v => typeof v === "string" && hex.test(v))) fail(400);
    const pickup = Buffer.from(claim.pickup, "hex");
    if (record.peer && (record.peer !== claim.peer || !timingSafeEqual(record.pickup, pickup))) fail(409);
    if (!record.peer) db.prepare("UPDATE pairings SET peer=?,pickup=? WHERE book=? AND mailbox=?").run(claim.peer, pickup, id, mailbox);
    return { generation: rotation.generation, version: rotation.version, remaining: record.expires - now };
  }
  if (method === "GET" && !action) {
    if (writer) return { peer: record.peer };
    if (same(record.pickup)) return { sealed: record.sealed };
    fail(403);
  }
  if (method === "DELETE" && !action) {
    if (!writer && !same(record.pickup)) fail(403);
    db.prepare("DELETE FROM pairings WHERE book=? AND mailbox=?").run(id, mailbox);
    return null;
  }
  if (!writer) fail(403);
  if (method === "POST" && action === "answer") {
    const answer = parseJson(payload);
    if (!record.peer || record.peer !== answer?.peer) fail(409);
    const size = 2 * (12 + 16 + 32 * rotation.version);
    if (typeof answer.sealed !== "string" || answer.sealed.length !== size || !/^[0-9a-f]+$/.test(answer.sealed)) fail(400);
    if (!record.sealed) db.prepare("UPDATE pairings SET sealed=? WHERE book=? AND mailbox=?").run(answer.sealed, id, mailbox);
    return null;
  }
  fail(405);
}

function hexBytes(raw) {
  if (typeof raw !== "string" || !/^(?:[a-f0-9]{2})+$/.test(raw)) fail(400);
  return Buffer.from(raw, "hex");
}

function envelopeVersion(bytes, kind, version) {
  return bytes.length >= 49 && bytes.subarray(0, 3).equals(Buffer.from("CNV"))
    && bytes[3] === 1 && bytes[4] === kind && bytes.readUInt32LE(5) === version;
}

function openRotation(db, id, book, state, payload) {
  const next = parseJson(payload);
  if (!next || next.expected !== state.generation || state.phase !== "ready" || state.version === 0xffffffff) fail(409);
  const version = state.version + 1;
  const generation = (BigInt(`0x${state.generation}`) + 1n).toString(16).padStart(16, "0");
  if (!sequence.test(generation) || next.generation !== generation || next.version !== version) fail(400);
  if (![next.data, next.box].every(value => typeof value === "string" && hex.test(value))) fail(400);
  const data = Buffer.from(next.data, "hex"), box = Buffer.from(next.box, "hex");
  if (data.equals(Buffer.from(book.data)) || box.equals(Buffer.from(book.box))) fail(400);
  const params = hexBytes(next.params), keybox = hexBytes(next.keybox);
  if (params.length !== 21 || !params.subarray(0, 4).equals(Buffer.from([67, 78, 80, 1]))
    || keybox.length < 47 || !keybox.subarray(0, 4).equals(Buffer.from([67, 78, 75, 1]))
    || keybox.subarray(4, 20).toString("hex") !== id
    || keybox.readBigUInt64LE(20) !== BigInt(`0x${generation}`)
    || !keybox.subarray(28, 45).equals(params.subarray(4))) fail(400);
  if (!Number.isSafeInteger(next.reserve) || next.reserve < 98 || next.reserve > maxBytes + 1024 * 1024 + 128
    || !Array.isArray(next.cutoff) || !next.cutoff.every(entry => Array.isArray(entry) && entry.length === 2
      && typeof entry[0] === "string" && typeof entry[1] === "string" && streamId.test(entry[0]) && sequence.test(entry[1]))) fail(400);
  const tips = db.prepare(`SELECT substr(path,5,32) AS stream, max(substr(path,38,16)) AS seq
    FROM objects WHERE book=? AND path GLOB 'log/*' AND deleted IS NULL GROUP BY stream ORDER BY stream`).all(id);
  if (tips.length !== next.cutoff.length || tips.some(({ stream, seq }, i) => stream !== next.cutoff[i][0] || seq !== next.cutoff[i][1])) fail(409);
  const used = db.prepare("SELECT coalesce(sum(length(bytes)),0) AS size FROM objects WHERE book=?").get(id).size;
  if (used + keybox.length + params.length + next.reserve > 512 * 1024 * 1024) fail(507);
  const insert = db.prepare("INSERT INTO objects VALUES(?,?,?,NULL) ON CONFLICT DO NOTHING");
  if (insert.run(id, `keyparams/${generation}`, params).changes !== 1
    || insert.run(id, `keybox/${generation}`, keybox).changes !== 1) fail(409);
  db.prepare("UPDATE books SET data=?,box=? WHERE id=?").run(data, box, id);
  db.prepare("INSERT OR REPLACE INTO journal_rotations VALUES(?,?,?,'pending',NULL)").run(id, generation, version);
}

function finishRotation(db, id, state, payload) {
  if (state.phase !== "pending") fail(409);
  // En-tête ASCII : génération, adresse <flux>/<numéro>, taille de la fiche. Puis fiche et corps.
  const end = payload.indexOf("\n\n");
  if (end < 0 || end > 90) fail(400);
  const [generation, path, length, ...extra] = payload.subarray(0, end).toString("ascii").split("\n");
  if (generation !== state.generation) fail(409);
  if (!snapshotName.test(path) || !/^\d{1,7}$/.test(length) || extra.length) fail(400);
  const start = end + 2, split = start + Number(length);
  const meta = payload.subarray(start, split), snap = payload.subarray(split);
  if (meta.length > 1024 * 1024 || snap.length > maxBytes
    || !envelopeVersion(meta, 5, state.version) || !envelopeVersion(snap, 2, state.version)) fail(400);
  const used = db.prepare("SELECT coalesce(sum(length(bytes)),0) AS size FROM objects WHERE book=?").get(id).size;
  if (used + meta.length + snap.length > 512 * 1024 * 1024) fail(507);
  const insert = db.prepare("INSERT INTO objects VALUES(?,?,?,NULL) ON CONFLICT DO NOTHING");
  if (insert.run(id, `snap/${path}`, snap).changes !== 1 || insert.run(id, `meta/${path}`, meta).changes !== 1) fail(409);
  db.prepare("UPDATE journal_rotations SET phase='ready',snapshot=? WHERE book=?").run(path, id);
}

/** Le relais compare les preuves dont le client a déjà vérifié le contenu chiffré. */
function maintain(db, id, operation) {
  if (operation?.since) {
    if (!Array.isArray(operation.since) || operation.since.length > 1024) fail(400);
    const scan = db.prepare(`SELECT count(*) AS entries, coalesce(sum(length(bytes)),0) AS bytes
      FROM objects WHERE book=? AND path>? AND path<=? AND deleted IS NULL`);
    let entries = 0, bytes = 0;
    for (const range of operation.since) {
      if (!Array.isArray(range) || range.length !== 2 || !range.every(name => typeof name === "string")
        || !streamId.test(range[0]) || !sequence.test(range[1])) fail(400);
      const [stream, after] = range;
      const counts = scan.get(id, `log/${stream}/${after}`, `log/${stream}/ffffffffffffffff`);
      entries += counts.entries;
      bytes += counts.bytes;
    }
    return JSON.stringify({ entries, bytes });
  }
  const { keep, remove } = operation ?? {};
  const valid = (names, min, max, types) => Array.isArray(names) && names.length >= min && names.length <= max
    && new Set(names).size === names.length
    && names.every(path => typeof path === "string" && journalPath.test(path) && types.includes(path.split("/")[0]));
  if (!valid(keep, 2, 1024, ["meta"]) || !valid(remove, 1, 256, ["meta", "log"]) || keep.some(path => remove.includes(path))) fail(400);
  const active = db.prepare("SELECT 1 FROM objects WHERE book=? AND path=? AND deleted IS NULL");
  for (const path of keep) {
    if (!active.get(id, path) || !active.get(id, `snap/${path.slice(5)}`)) fail(409);
  }
  const later = db.prepare("SELECT 1 FROM objects WHERE book=? AND path>? AND path<=? AND deleted IS NULL LIMIT 1");
  const retire = db.prepare("UPDATE objects SET deleted=unixepoch() WHERE book=? AND path=? AND deleted IS NULL");
  for (const path of remove.slice().sort().reverse()) {
    if (path.startsWith("log/") && active.get(id, path) && !later.get(id, path, `${path.slice(0, -16)}ffffffffffffffff`)) fail(409);
    retire.run(id, path);
    if (path.startsWith("meta/")) retire.run(id, `snap/${path.slice(5)}`);
  }
  return null;
}

export function relay(filename, provision) {
  if (!hex.test(provision))
    throw Error("CARNET_RELAY_CREATE doit contenir 32 octets en hexadécimal.");
  const db = new DatabaseSync(filename);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
    CREATE TABLE IF NOT EXISTS books(id TEXT PRIMARY KEY, data BLOB, box BLOB, admin BLOB);
    CREATE TABLE IF NOT EXISTS objects(book TEXT, path TEXT, bytes BLOB NOT NULL, deleted INTEGER, PRIMARY KEY(book,path));
    CREATE TABLE IF NOT EXISTS journal_migrations(book TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS journal_rotations(book TEXT PRIMARY KEY, generation TEXT NOT NULL, version INTEGER NOT NULL,
      phase TEXT NOT NULL, snapshot TEXT);
    CREATE TABLE IF NOT EXISTS pairings(book TEXT, mailbox TEXT, generation TEXT NOT NULL, expires INTEGER NOT NULL,
      invite BLOB NOT NULL, peer TEXT, pickup BLOB, sealed TEXT, PRIMARY KEY(book,mailbox));
    CREATE INDEX IF NOT EXISTS pairings_expiration ON pairings(expires);
    CREATE TABLE IF NOT EXISTS journal_activity(book TEXT, stream TEXT, written INTEGER NOT NULL, PRIMARY KEY(book,stream));`);
  const migrated = db.prepare("SELECT 1 FROM journal_migrations WHERE book=?");
  const rotationFor = db.prepare("SELECT generation,version,phase,snapshot FROM journal_rotations WHERE book=?");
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
      const maintenance = key === "maintenance";
      const rotationControl = key === "rotation";
      const pairing = pairingPath.exec(key);
      if (rotationControl && (req.method === "POST" || req.method === "PUT")) {
        const owner = db.prepare("SELECT admin FROM books WHERE id=?").get(id);
        if (!same(owner?.admin)) fail(403);
      }
      if (req.method === "PUT" && !rotationControl) {
        if (!pathPattern.test(key)) fail(400);
        const owner = db
          .prepare("SELECT data,admin FROM books WHERE id=?")
          .get(id);
        if (!same(owner?.data) && !same(owner?.admin)) fail(403);
      }
      let payload = null;
      if (migration && req.method === "POST") await body(req, 0);
      else if (rotationControl && req.method === "POST") payload = await body(req, 256 * 1024);
      else if (rotationControl && req.method === "PUT") payload = await body(req, maxBytes + 1024 * 1024 + 128);
      else if (maintenance && req.method === "POST") payload = await body(req, 128 * 1024);
      else if (pairing && req.method === "POST") payload = await body(req, pairing[2] === "answer" ? 256 * 1024 : 512);
      else if (control || req.method === "PUT") payload = await body(req, control ? 8192 : maxBytes);
      // Aucun await entre la vérification des jetons et la fin de la transaction.
      db.exec("BEGIN IMMEDIATE");
      try {
        const book = db.prepare("SELECT * FROM books WHERE id=?").get(id);
        const admin = same(book?.admin);
        const writer = same(book?.data);
        const rotation = rotationFor.get(id) ?? initialRotation;
        let status = 200,
          result;
        if (control) {
          if (req.method === "POST") {
            if (!same(hash(Buffer.from(provision, "hex")))) fail(403);
            if (book) fail(409);
          } else {
            if (!admin) fail(403);
            if (migrated.get(id)) fail(409);
            db.prepare("DELETE FROM pairings WHERE book=?").run(id);
          }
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
        } else if (rotationControl) {
          if (!book) fail(404);
          if (req.method === "GET") {
            res.setHeader("Content-Type", "application/json");
            result = JSON.stringify(rotation);
          } else {
            if (!admin) fail(403);
            if (!migrated.get(id)) fail(409);
            if (req.method === "POST") {
              openRotation(db, id, book, rotation, payload);
              db.prepare("DELETE FROM pairings WHERE book=?").run(id);
            }
            else if (req.method === "PUT") finishRotation(db, id, rotation, payload);
            else fail(405);
            status = 204;
          }
        } else if (pairing) {
          if (!book) fail(404);
          if (!digest) fail(403);
          const value = pairDevice(db, id, pairing[1], pairing[2], req.method, writer, same, rotation, payload);
          if (value === null) status = 204;
          else {
            res.setHeader("Content-Type", "application/json");
            result = JSON.stringify(value);
          }
        } else if (key === "activity") {
          if (!book) fail(404);
          if (!writer && !admin) fail(403);
          if (req.method !== "GET") fail(405);
          const after = url.searchParams.get("after") ?? "";
          if (after && !streamId.test(after)) fail(400);
          const rows = db.prepare("SELECT stream,written FROM journal_activity WHERE book=? AND stream>? ORDER BY stream LIMIT 256").all(id, after);
          res.setHeader("Content-Type", "application/json");
          result = JSON.stringify(rows.map(row => [row.stream, row.written]));
        } else if (maintenance) {
          if (!book) fail(404);
          if (!writer && !admin) fail(403);
          if (req.method !== "POST") fail(405);
          if (rotation.phase === "pending") fail(409);
          const operation = parseJson(payload);
          if (rotation.snapshot && Array.isArray(operation?.remove) && operation.remove.includes(`meta/${rotation.snapshot}`)) fail(409);
          result = maintain(db, id, operation);
          status = result === null ? 204 : 200;
          if (status === 200) res.setHeader("Content-Type", "application/json");
        } else {
          if (!book) fail(404);
          const prefix = url.searchParams.get("prefix");
          const list = key === "" && req.method === "GET" && prefix !== null;
          if (!list && !pathPattern.test(key)) fail(400);
          const resource = list ? prefix : key;
          const read = req.method === "GET";
          if (read && !admin && !list && resource.startsWith("keybox/") && resource !== `keybox/${rotation.generation}`) fail(403);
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
          if (!read && rotation.phase === "pending") fail(409);
          if (!read && rotation.snapshot && [`meta/${rotation.snapshot}`, `snap/${rotation.snapshot}`].includes(key)) fail(409);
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
            if (rotation.version > 1) {
              const kind = { log: 1, snap: 2, media: 3, meta: 5 }[key.split("/")[0]];
              if (kind && !envelopeVersion(payload, kind, rotation.version)) fail(409);
            }
            if (key.startsWith("meta/") && !db.prepare("SELECT 1 FROM objects WHERE book=? AND path=? AND deleted IS NULL").get(id, `snap/${key.slice(5)}`)) fail(409);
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
              if (key.startsWith("log/")) {
                db.prepare(`INSERT INTO journal_activity VALUES(?,?,?) ON CONFLICT(book,stream)
                  DO UPDATE SET written=max(written,excluded.written)`).run(id, key.slice(4, 36), Date.now());
              }
              if (key.startsWith("archive/")) {
                const prefix = key.slice(0, key.lastIndexOf("/") + 1);
                db.prepare(
                  "UPDATE objects SET deleted=unixepoch() WHERE book=? AND path GLOB ? AND path<? AND deleted IS NULL",
                ).run(id, prefix + "*", key);
              }
              status = 201;
            }
          } else if (req.method === "DELETE" && !key.startsWith("key")) {
            if (journalPath.test(key) && !admin) fail(403);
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
    () => db.exec(`DELETE FROM objects WHERE deleted<=unixepoch()-2592000
        AND path NOT GLOB 'log/*' AND path NOT GLOB 'snap/*' AND path NOT GLOB 'meta/*';
      UPDATE objects SET bytes=X'' WHERE deleted<=unixepoch()-2592000 AND length(bytes)>0
        AND (path GLOB 'log/*' OR path GLOB 'snap/*' OR path GLOB 'meta/*');
      DELETE FROM pairings WHERE expires<=unixepoch()*1000;`),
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
