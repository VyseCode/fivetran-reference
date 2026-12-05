import { NextResponse } from "next/server";
import { connectDb } from "@/lib/db";
import { apiError } from "@/lib/http";
import { UpdateConnectorSchema, zodMessage } from "@/lib/validation";
import { deleteConnector, getConnector, updateConnector } from "@/lib/services/connectors";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    await connectDb();
    const { id } = await params;
    return NextResponse.json({ connector: await getConnector(id) });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const body = await request.json();
    const parsed = UpdateConnectorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
    }
    if (!Object.keys(parsed.data).length) {
      return NextResponse.json({ error: "Provide at least one connector setting to update." }, { status: 400 });
    }
    await connectDb();
    const { id } = await params;
    return NextResponse.json({ connector: await updateConnector(id, parsed.data) });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    await connectDb();
    const { id } = await params;
    await deleteConnector(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
