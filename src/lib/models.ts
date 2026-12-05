import mongoose, { Schema } from "mongoose";
import type { SchemaColumn } from "@/lib/domain";

const ColumnSchema = new Schema<SchemaColumn>(
  {
    name: { type: String, required: true },
    type: { type: String, required: true },
    mode: { type: String, required: true },
    description: { type: String, default: "" },
  },
  { _id: false },
);

const ConnectorSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 64 },
    source: { type: String, required: true },
    sourceKey: { type: String, required: true },
    destination: { type: String, required: true },
    syncMode: { type: String, enum: ["incremental", "full"], default: "incremental" },
    schedule: { type: String, enum: ["5 minutes", "15 minutes", "hourly", "daily"], default: "hourly" },
    status: { type: String, enum: ["active", "paused", "syncing", "failed"], default: "active" },
    schema: { type: [ColumnSchema], default: [] },
    rowCount: { type: Number, default: 0 },
    fixtureTarget: { type: Number, default: 0 },
    schemaVersion: { type: Number, default: 1 },
    lastSyncAt: { type: Date, default: null },
    nextSyncAt: { type: Date, default: null },
  },
  { timestamps: true },
);
ConnectorSchema.index({ name: 1 }, { unique: true });

const SyncRunSchema = new Schema(
  {
    connectorId: { type: Schema.Types.ObjectId, ref: "Connector", required: true, index: true },
    connectorName: { type: String, required: true },
    status: { type: String, enum: ["succeeded", "failed"], required: true },
    mode: { type: String, enum: ["incremental", "full"], required: true },
    startedAt: { type: Date, required: true, index: true },
    durationSeconds: { type: Number, default: 0 },
    rowsSynced: { type: Number, default: 0 },
    message: { type: String, required: true },
    logs: { type: [String], default: [] },
    schemaChanges: { type: [String], default: [] },
  },
  { timestamps: true },
);

const SchemaChangeSchema = new Schema(
  {
    connectorId: { type: Schema.Types.ObjectId, ref: "Connector", required: true, index: true },
    connectorName: { type: String, required: true },
    tableName: { type: String, required: true },
    columnName: { type: String, required: true },
    changeType: { type: String, enum: ["added", "modified", "removed"], required: true },
    detectedAt: { type: Date, default: Date.now },
    runId: { type: Schema.Types.ObjectId, ref: "SyncRun", default: null },
  },
  { timestamps: true },
);

export const Connector =
  (mongoose.models.Connector as mongoose.Model<any>) ??
  mongoose.model("Connector", ConnectorSchema);
export const SyncRun =
  (mongoose.models.SyncRun as mongoose.Model<any>) ??
  mongoose.model("SyncRun", SyncRunSchema);
export const SchemaChange =
  (mongoose.models.SchemaChange as mongoose.Model<any>) ??
  mongoose.model("SchemaChange", SchemaChangeSchema);
