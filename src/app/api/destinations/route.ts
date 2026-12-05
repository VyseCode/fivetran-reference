import { NextResponse } from "next/server";
import { destinations } from "@/lib/domain";

export async function GET() {
  return NextResponse.json({ destinations });
}
