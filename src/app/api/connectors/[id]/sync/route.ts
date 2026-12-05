import { NextResponse } from "next/server";
import { connectDb } from "@/lib/db";
import { apiError } from "@/lib/http";
import { RunSyncSchema, zodMessage } from "@/lib/validation";
import { runSync } from "@/lib/services/sync";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = RunSyncSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
    }
    await connectDb();
    const { id } = await params;
    return NextResponse.json(await runSync(id, parsed.data));
  } catch (error) {
    return apiError(error);
  }
}
