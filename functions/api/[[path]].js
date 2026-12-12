// Cloudflare Pages Function — the invitation's backend.
// Needs: a D1 database bound as `DB`, and a secret `ADMIN_PASSWORD`.
// Tables are created automatically on first request.
//
// Public:
//   GET  /api/event            event details (or null → page uses its built-in defaults)
//   GET  /api/rsvp/:guestId    a guest's own reply (guestId is a random id kept in their browser)
//   PUT  /api/rsvp/:guestId    save / update that reply
//   GET  /api/wishes           blessings wall (no ids exposed)
//   PUT  /api/wish/:guestId    save / update that guest's blessing
// Host (Authorization: Bearer <ADMIN_PASSWORD>):
//   POST   /api/admin/login
//   GET    /api/admin/rsvps
//   GET    /api/admin/wishes
//   DELETE /api/admin/rsvp/:id
//   DELETE /api/admin/wish/:id
//   PUT    /api/admin/event

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

const str = (v, n) => String(v ?? "").trim().slice(0, n);
const okId = (id) => typeof id === "string" && /^[A-Za-z0-9-]{8,64}$/.test(id);

let ready = false;
async function init(db) {
  if (ready) return;
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS event (id INTEGER PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER)"),
    db.prepare("CREATE TABLE IF NOT EXISTS rsvps (id TEXT PRIMARY KEY, name TEXT NOT NULL, response TEXT NOT NULL, guests INTEGER NOT NULL, note TEXT, at INTEGER NOT NULL)"),
    db.prepare("CREATE TABLE IF NOT EXISTS wishes (id TEXT PRIMARY KEY, name TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL)"),
  ]);
  ready = true;
}

async function sha(s) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}
async function sameSecret(a, b) {
  if (!a || !b) return false;
  const [x, y] = await Promise.all([sha(a), sha(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
async function isHost(request, env) {
  const t = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  return sameSecret(t, env.ADMIN_PASSWORD);
}

// Light brute-force guard for the login (per instance, per IP).
const tries = new Map();
function tooMany(ip) {
  const now = Date.now();
  const t = (tries.get(ip) || []).filter((x) => now - x < 60_000);
  t.push(now);
  tries.set(ip, t);
  return t.length > 8;
}

const EVENT_KEYS = ["name1", "name2", "hostLine", "inviteLine", "date", "time", "venue", "address", "maps", "follow", "rsvpBy", "whatsapp", "message", "schedule"];

export async function onRequest({ request, env, params }) {
  if (!env.DB) return json({ error: "Database not connected. Add a D1 binding named DB in the Pages project settings." }, 500);
  const db = env.DB;
  const method = request.method;
  const [a, b, c] = Array.isArray(params.path) ? params.path : [params.path];

  try {
    await init(db);

    // ── public ──
    if (a === "event" && method === "GET") {
      const row = await db.prepare("SELECT data FROM event WHERE id = 1").first();
      return json({ data: row ? JSON.parse(row.data) : null });
    }

    if (a === "rsvp" && okId(b)) {
      if (method === "GET") {
        const row = await db.prepare("SELECT name, response, guests, note, at FROM rsvps WHERE id = ?").bind(b).first();
        return json(row || null);
      }
      if (method === "PUT") {
        const d = await request.json().catch(() => ({}));
        const name = str(d.name, 80);
        if (!name) return json({ error: "Please add your name." }, 400);
        const response = d.response === "no" ? "no" : "yes";
        const guests = response === "yes" ? Math.max(1, Math.min(10, parseInt(d.guests, 10) || 1)) : 0;
        await db
          .prepare(
            "INSERT INTO rsvps (id, name, response, guests, note, at) VALUES (?, ?, ?, ?, ?, ?) " +
              "ON CONFLICT(id) DO UPDATE SET name = excluded.name, response = excluded.response, guests = excluded.guests, note = excluded.note, at = excluded.at"
          )
          .bind(b, name, response, guests, str(d.note, 400), Date.now())
          .run();
        return json({ ok: true });
      }
    }

    if (a === "wishes" && method === "GET") {
      const { results } = await db.prepare("SELECT name, text, at FROM wishes ORDER BY at DESC LIMIT 300").all();
      return json(results);
    }

    if (a === "wish" && okId(b) && method === "PUT") {
      const d = await request.json().catch(() => ({}));
      const name = str(d.name, 80), text = str(d.text, 280);
      if (!name || !text) return json({ error: "Name and blessing are both needed." }, 400);
      await db
        .prepare("INSERT INTO wishes (id, name, text, at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, text = excluded.text, at = excluded.at")
        .bind(b, name, text, Date.now())
        .run();
      return json({ ok: true });
    }

    // ── host ──
    if (a === "admin") {
      if (!env.ADMIN_PASSWORD) return json({ error: "Set the ADMIN_PASSWORD secret in the Pages project settings." }, 500);

      if (b === "login" && method === "POST") {
        const ip = request.headers.get("cf-connecting-ip") || "x";
        if (tooMany(ip)) return json({ error: "Too many attempts. Wait a minute." }, 429);
        const d = await request.json().catch(() => ({}));
        return (await sameSecret(str(d.password, 200), env.ADMIN_PASSWORD)) ? json({ ok: true }) : json({ error: "Wrong password" }, 401);
      }

      if (!(await isHost(request, env))) return json({ error: "Unauthorized" }, 401);

      if (b === "rsvps" && method === "GET") {
        const { results } = await db.prepare("SELECT id, name, response, guests, note, at FROM rsvps ORDER BY at DESC").all();
        return json(results);
      }
      if (b === "wishes" && method === "GET") {
        const { results } = await db.prepare("SELECT id, name, text, at FROM wishes ORDER BY at DESC").all();
        return json(results);
      }
      if (b === "rsvp" && okId(c) && method === "DELETE") {
        await db.prepare("DELETE FROM rsvps WHERE id = ?").bind(c).run();
        return json({ ok: true });
      }
      if (b === "wish" && okId(c) && method === "DELETE") {
        await db.prepare("DELETE FROM wishes WHERE id = ?").bind(c).run();
        return json({ ok: true });
      }
      if (b === "event" && method === "PUT") {
        const d = await request.json().catch(() => ({}));
        const out = {};
        for (const k of EVENT_KEYS) out[k] = str(d[k], k === "message" || k === "schedule" ? 2000 : 300);
        if (out.maps && !/^https:\/\//.test(out.maps)) return json({ error: "The maps link must start with https://" }, 400);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(out.date)) return json({ error: "Pick a valid date." }, 400);
        if (out.time && !/^\d{2}:\d{2}$/.test(out.time)) return json({ error: "Pick a valid time." }, 400);
        await db
          .prepare("INSERT INTO event (id, data, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at")
          .bind(JSON.stringify(out), Date.now())
          .run();
        return json({ ok: true });
      }
    }

    return json({ error: "Not found" }, 404);
  } catch (err) {
    return json({ error: "Something went wrong on the server." }, 500);
  }
}
