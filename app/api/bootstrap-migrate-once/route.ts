export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";
import { MIGRATIONS } from "@/lib/migrations";
import { getDatabaseUrl } from "@/lib/database-url";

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
    return NextResponse.json({ error: String(err), results }, { status: 500 });
  } finally {
    await pool.end();
  }
}
