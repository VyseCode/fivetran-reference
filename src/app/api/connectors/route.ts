import { NextResponse } from "next/server";
import { connectDb } from "@/lib/db";
import { apiError } from "@/lib/http";
import { CreateConnectorSchema, zodMessage } from "@/lib/validation";
import { createConnector, listConnectors } from "@/lib/services/connectors";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await connectDb();
    return NextResponse.json({ connectors: await listConnectors() });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = CreateConnectorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
    }
    await connectDb();
    return NextResponse.json({ connector: await createConnector(parsed.data) }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
