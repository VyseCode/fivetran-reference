import mongoose from "mongoose";
import { nextSyncDate, ServiceError } from "@/lib/services/connectors";
import { Connector, SchemaChange, SyncRun } from "@/lib/models";
import { toRunRecord, type SchemaColumn } from "@/lib/domain";
import { changedFixtureRows, mergedFixtureRowCount } from "@/lib/simulation";

type SyncOptions = {
  mode?: "incremental" | "full";
  simulateFailure?: boolean;
  schemaChange?: boolean;
};

export async function runSync(id: string, options: SyncOptions = {}) {
  if (!mongoose.isValidObjectId(id)) throw new ServiceError("Connector not found.", 404);
  const connector = await Connector.findById(id);
  if (!connector) throw new ServiceError("Connector not found.", 404);
  if (connector.status === "paused") throw new ServiceError("Resume this connector before syncing.", 409);

  const startedAt = new Date();
  const mode = options.mode ?? connector.syncMode;
  const targetRows = Number(connector.fixtureTarget || 0);
  const tableName = `${String(connector.source).toLowerCase().replace(/[^a-z0-9]+/g, "_")}_records`;
  const logs = [
    `Starting ${mode} sync for ${connector.name}.`,
    `Loaded deterministic fixture: ${tableName}.`,
    `Validated ${connector.schema.length} source columns and destination mapping.`,
  ];

  if (options.simulateFailure) {
    logs.push("Fixture validation returned the requested demo error: required field mismatch.");
    logs.push("No destination rows were changed. Resume or retry to continue.");
    const run = await SyncRun.create({
      connectorId: connector._id,
      connectorName: connector.name,
      status: "failed",
      mode,
      startedAt,
      durationSeconds: 4,
      rowsSynced: 0,
      message: "Synthetic fixture validation failed. No rows were changed.",
      logs,
      schemaChanges: [],
    });
    connector.status = "failed";
    await connector.save();
    return { run: toRunRecord(run.toObject()), connector: connector.toObject(), schemaChanges: [] };
  }

  const rowsSynced = changedFixtureRows(mode, targetRows);
  logs.push(
    mode === "full"
      ? `Rebuilt local destination preview from ${targetRows.toLocaleString()} fixed fixture rows.`
      : `Merged ${rowsSynced.toLocaleString()} changed fixture rows with idempotent keys.`,
  );
  logs.push(`Destination row count remains ${targetRows.toLocaleString()} after idempotent merge.`);

  const addedColumn = options.schemaChange ? "sync_batch_id" : null;
  const schemaChanges: string[] = [];
  if (addedColumn && !connector.schema.some((column: SchemaColumn) => column.name === addedColumn)) {
    connector.schema.push({
      name: addedColumn,
      type: "VARCHAR",
      mode: "NULLABLE",
      description: "Synthetic batch identifier added by the schema-change demo.",
    });
    connector.schemaVersion = Number(connector.schemaVersion ?? 1) + 1;
    schemaChanges.push(addedColumn);
    logs.push(`Schema change detected: added ${tableName}.${addedColumn} (VARCHAR).`);
  }
  logs.push("Sync completed successfully. No network connections were opened.");

  const run = await SyncRun.create({
    connectorId: connector._id,
    connectorName: connector.name,
    status: "succeeded",
    mode,
    startedAt,
    durationSeconds: 12 + (targetRows % 41),
    rowsSynced,
    message: schemaChanges.length
      ? `Sync completed with ${schemaChanges.length} schema change.`
      : "Sync completed successfully. Destination merge was idempotent.",
    logs,
    schemaChanges,
  });
  if (schemaChanges.length) {
    await SchemaChange.create({
      connectorId: connector._id,
      connectorName: connector.name,
      tableName,
      columnName: addedColumn,
      changeType: "added",
      detectedAt: startedAt,
      runId: run._id,
    });
  }
  connector.status = "active";
  connector.syncMode = mode;
  connector.rowCount = mergedFixtureRowCount(connector.rowCount, targetRows);
  connector.lastSyncAt = startedAt;
  connector.nextSyncAt = nextSyncDate(connector.schedule, startedAt);
  await connector.save();

  return {
    run: toRunRecord(run.toObject()),
    connector: connector.toObject(),
    schemaChanges,
  };
}
