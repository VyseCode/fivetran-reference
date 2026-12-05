import { NextResponse } from "next/server";
import { connectDb } from "@/lib/db";
import { apiError } from "@/lib/http";
import { dashboardSnapshot } from "@/lib/services/connectors";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await connectDb();
    return NextResponse.json(await dashboardSnapshot());
  } catch (error) {
    return apiError(error);
  }
}
