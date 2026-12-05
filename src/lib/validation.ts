import { z } from "zod";
import { ConnectorInputSchema, syncModes, syncStatuses } from "@/lib/domain";

export const CreateConnectorSchema = ConnectorInputSchema.extend({
  fixtureTarget: z.number().int().min(1).max(1_000_000).optional(),
});

export const UpdateConnectorSchema = z.object({
  name: z.string().trim().min(2).max(64).optional(),
  destination: z.string().trim().min(2).max(48).optional(),
  syncMode: z.enum(syncModes).optional(),
  schedule: z.enum(["5 minutes", "15 minutes", "hourly", "daily"]).optional(),
  status: z.enum(syncStatuses).optional(),
});

export const RunSyncSchema = z.object({
  mode: z.enum(syncModes).optional(),
  simulateFailure: z.boolean().optional(),
  schemaChange: z.boolean().optional(),
});

export function zodMessage(error: z.ZodError) {
  return error.issues.map((issue) => `${issue.path.join(".") || "input"}: ${issue.message}`).join("; ");
}
