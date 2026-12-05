import mongoose from "mongoose";
import {
  destinations,
  schemaForSource,
  toConnectorRecord,
  toRunRecord,
  type ConnectorInput,
} from "@/lib/domain";
import { Connector, SchemaChange, SyncRun } from "@/lib/models";
import { fixtureTargetForSource } from "@/lib/simulation";

const scheduleMinutes: Record<ConnectorInput["schedule"], number> = {
  "5 minutes": 5,
  "15 minutes": 15,
  hourly: 60,
  daily: 24 * 60,
};

export class ServiceError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
    this.name = "ServiceError";
  }
}

export function nextSyncDate(schedule: ConnectorInput["schedule"], from = new Date()) {
  return new Date(from.getTime() + scheduleMinutes[schedule] * 60_000);
}

export function ensureDestination(name: string) {
  if (!destinations.some((destination) => destination.name === name)) {
    throw new ServiceError("Choose one of the configured demo destinations.");
  }
}

export async function listConnectors() {
  const docs = await Connector.find().sort({ updatedAt: -1 }).lean();
  return docs.map((doc) => toConnectorRecord(doc as unknown as Record<string, unknown>));
}

export async function createConnector(input: ConnectorInput & { fixtureTarget?: number }) {
  ensureDestination(input.destination);
  const existing = await Connector.findOne({ name: input.name }).lean();
  if (existing) throw new ServiceError("A connector with this name already exists.", 409);
  const connector = await Connector.create({
    ...input,
    schema: schemaForSource(input.source),
    fixtureTarget: input.fixtureTarget ?? fixtureTargetForSource(input.source),
    rowCount: 0,
    schemaVersion: 1,
    lastSyncAt: null,
    nextSyncAt: nextSyncDate(input.schedule),
    status: input.status,
  });
  return toConnectorRecord(connector.toObject());
}

export async function updateConnector(id: string, update: Record<string, unknown>) {
  if (!mongoose.isValidObjectId(id)) throw new ServiceError("Connector not found.", 404);
  if (typeof update.destination === "string") ensureDestination(update.destination);
  const changes = { ...update };
  if (typeof update.schedule === "string" && Object.hasOwn(scheduleMinutes, update.schedule)) {
    changes.nextSyncAt = nextSyncDate(update.schedule as ConnectorInput["schedule"]);
  }
  const connector = await Connector.findByIdAndUpdate(id, { $set: changes }, { returnDocument: "after", runValidators: true });
  if (!connector) throw new ServiceError("Connector not found.", 404);
  return toConnectorRecord(connector.toObject());
}

export async function deleteConnector(id: string) {
  if (!mongoose.isValidObjectId(id)) throw new ServiceError("Connector not found.", 404);
  const connector = await Connector.findById(id);
  if (!connector) throw new ServiceError("Connector not found.", 404);
  await Promise.all([
    SyncRun.deleteMany({ connectorId: connector._id }),
    SchemaChange.deleteMany({ connectorId: connector._id }),
    connector.deleteOne(),
  ]);
}

export async function getConnector(id: string) {
  if (!mongoose.isValidObjectId(id)) throw new ServiceError("Connector not found.", 404);
  const doc = await Connector.findById(id).lean();
  if (!doc) throw new ServiceError("Connector not found.", 404);
  return toConnectorRecord(doc as unknown as Record<string, unknown>);
}

export async function dashboardSnapshot() {
  const [connectors, runs, schemaChanges] = await Promise.all([
    Connector.find().sort({ updatedAt: -1 }).lean(),
    SyncRun.find().sort({ startedAt: -1 }).limit(12).lean(),
    SchemaChange.find().sort({ detectedAt: -1 }).limit(8).lean(),
  ]);
  return {
    connectors: connectors.map((doc) => toConnectorRecord(doc as unknown as Record<string, unknown>)),
    runs: runs.map((doc) => toRunRecord(doc as unknown as Record<string, unknown>)),
    schemaChanges: schemaChanges.map((change) => ({
      id: String(change._id),
      connectorId: String(change.connectorId),
      connectorName: change.connectorName,
      tableName: change.tableName,
      columnName: change.columnName,
      changeType: change.changeType,
      detectedAt: new Date(change.detectedAt).toISOString(),
    })),
    destinations,
  };
}

export async function getRun(id: string) {
  if (!mongoose.isValidObjectId(id)) throw new ServiceError("Sync run not found.", 404);
  const doc = await SyncRun.findById(id).lean();
  if (!doc) throw new ServiceError("Sync run not found.", 404);
  return toRunRecord(doc as unknown as Record<string, unknown>);
}
