export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";
import { MIGRATIONS } from "@/lib/migrations";
import { getDatabaseUrl } from "@/lib/database-url";

// Temporary one-time bootstrap: the admin-login migrate trigger wasn't firing
// in production, blocking the Daily Check-in feature. Protected by a secret
// only set for this one run; this file is deleted right after use.
export async function POST(req: NextRequest) {
  const secret = process.env.RUN_MIGRATE_ONCE_SECRET;
  if (!secret || req.headers.get("x-bootstrap-secret") !== secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const pool = new Pool({
    connectionString: getDatabaseUrl(),
    connectionTimeoutMillis: 8000,
  });
  const results: string[] = [];
  try {
    for (const m of MIGRATIONS) {
      const { rows } = await pool.query(m.check);
      const needed = m.invert ? rows.length > 0 : rows.length === 0;
      if (needed) {
        await pool.query(m.sql);
        results.push(`✓ ${m.label}`);
      } else {
        results.push(`— ${m.label} (already done)`);
      }
    }
    return NextResponse.json({ ok: true, results });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  } finally {
    await pool.end();
  }
}
