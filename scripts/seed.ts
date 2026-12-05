import mongoose from "mongoose";
import { connectDb } from "../src/lib/db";
import { Connector, SyncRun } from "../src/lib/models";
import { schemaForSource } from "../src/lib/domain";

const fixtures = [
  { name: "Salesforce Production", source: "Salesforce", sourceKey: "SF", destination: "Snowflake · Analytics", syncMode: "incremental", schedule: "hourly", rowCount: 12480, lastMinutes: 8 },
  { name: "Postgres — app database", source: "PostgreSQL", sourceKey: "PG", destination: "Snowflake · Analytics", syncMode: "incremental", schedule: "15 minutes", rowCount: 48320, lastMinutes: 23 },
  { name: "Shopify store", source: "Shopify", sourceKey: "SH", destination: "BigQuery · Marketing", syncMode: "full", schedule: "daily", rowCount: 8940, lastMinutes: 51 },
  { name: "HubSpot Marketing", source: "HubSpot", sourceKey: "HS", destination: "Redshift · Warehouse", syncMode: "incremental", schedule: "hourly", rowCount: 27160, lastMinutes: 116 },
] as const;

async function seed() {
  await connectDb();
  for (const [index, fixture] of fixtures.entries()) {
    const lastSyncAt = new Date(Date.now() - fixture.lastMinutes * 60_000);
    const nextSyncAt = new Date(Date.now() + 18 * 60_000 + index * 6 * 60_000);
    const connector = await Connector.findOneAndUpdate(
      { name: fixture.name },
      {
        $setOnInsert: {
          name: fixture.name,
          source: fixture.source,
          sourceKey: fixture.sourceKey,
          schema: schemaForSource(fixture.source),
          schemaVersion: 1,
          status: "active",
        },
        $set: {
          destination: fixture.destination,
          syncMode: fixture.syncMode,
          schedule: fixture.schedule,
          fixtureTarget: fixture.rowCount,
          rowCount: fixture.rowCount,
          lastSyncAt,
          nextSyncAt,
        },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
    );
    await SyncRun.updateOne(
      { connectorId: connector._id, message: "Baseline fixture sync completed" },
      {
        $setOnInsert: {
          connectorId: connector._id,
          connectorName: fixture.name,
          status: "succeeded",
          mode: fixture.syncMode,
          startedAt: lastSyncAt,
          durationSeconds: 18 + index * 7,
          rowsSynced: fixture.rowCount,
          message: "Baseline fixture sync completed",
          logs: [
            "Connector initialized from a fixed synthetic source fixture.",
            `Validated ${schemaForSource(fixture.source).length} columns in ${fixture.source.toLowerCase()}_records.`,
            `Merged ${fixture.rowCount.toLocaleString()} deterministic demo rows into the local destination preview.`,
            "No external source or destination was contacted.",
          ],
          schemaChanges: [],
        },
      },
      { upsert: true },
    );
  }
  const [connectors, runs, changes] = await Promise.all([
    Connector.countDocuments(),
    SyncRun.countDocuments(),
    (await import("../src/lib/models")).SchemaChange.countDocuments(),
  ]);
  console.log(`Seed complete: ${connectors} connectors, ${runs} sync runs, ${changes} schema changes.`);
}

seed()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => mongoose.disconnect());
