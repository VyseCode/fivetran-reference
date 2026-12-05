import { NextResponse } from "next/server";
import { connectDb } from "@/lib/db";
import { apiError } from "@/lib/http";
import { SyncRun } from "@/lib/models";
import { toRunRecord } from "@/lib/domain";

export async function GET(request: Request) {
  try {
    await connectDb();
    const url = new URL(request.url);
    const status = url.searchParams.get("status");
    const connectorId = url.searchParams.get("connectorId");
    const query = url.searchParams.get("q")?.trim();
    const filter: Record<string, unknown> = {};
    if (status === "succeeded" || status === "failed") filter.status = status;
    if (connectorId) filter.connectorId = connectorId;
    if (query) filter.connectorName = { $regex: query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
    const docs = await SyncRun.find(filter).sort({ startedAt: -1 }).limit(50).lean();
    return NextResponse.json({ runs: docs.map((doc) => toRunRecord(doc as unknown as Record<string, unknown>)) });
  } catch (error) {
    return apiError(error);
  }
}
