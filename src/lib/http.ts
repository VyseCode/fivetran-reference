import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { ServiceError } from "@/lib/services/connectors";

export function apiError(error: unknown) {
  if (error instanceof ServiceError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof SyntaxError) {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (mongoose.connection.readyState !== 1) {
    return NextResponse.json({ error: "Local MongoDB is unavailable. Check MONGODB_URI and try again." }, { status: 503 });
  }
  console.error("API request failed:", error);
  return NextResponse.json({ error: "The request could not be completed." }, { status: 500 });
}
