import { NextResponse } from "next/server";
import { connectDb } from "@/lib/db";
import { apiError } from "@/lib/http";
import { getRun } from "@/lib/services/connectors";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    await connectDb();
    const { id } = await params;
    return NextResponse.json({ run: await getRun(id) });
  } catch (error) {
    return apiError(error);
  }
}
