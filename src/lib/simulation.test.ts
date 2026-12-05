import { describe, expect, it } from "vitest";
import { ConnectorInputSchema, schemaForSource } from "./domain";
import { changedFixtureRows, fixtureTargetForSource, mergedFixtureRowCount } from "./simulation";

describe("synthetic sync fixtures", () => {
  it("uses a stable fixture row target for each source", () => {
    expect(fixtureTargetForSource("Salesforce")).toBe(fixtureTargetForSource("Salesforce"));
    expect(fixtureTargetForSource("Salesforce")).not.toBe(fixtureTargetForSource("Shopify"));
  });

  it("keeps local destination counts idempotent over repeated syncs", () => {
    const target = fixtureTargetForSource("PostgreSQL");
    const afterFirst = mergedFixtureRowCount(0, target);
    const afterSecond = mergedFixtureRowCount(afterFirst, target);
    const afterThird = mergedFixtureRowCount(afterSecond, target);
    expect([afterFirst, afterSecond, afterThird]).toEqual([target, target, target]);
  });

  it("simulates incremental and full sync counts within fixture bounds", () => {
    expect(changedFixtureRows("full", 4000)).toBe(4000);
    expect(changedFixtureRows("incremental", 4000)).toBe(144);
    expect(changedFixtureRows("incremental", 100)).toBe(12);
  });

  it("validates connector inputs before persistence", () => {
    const valid = ConnectorInputSchema.safeParse({
      name: "Salesforce production",
      source: "Salesforce",
      sourceKey: "SF",
      destination: "Snowflake · Analytics",
      syncMode: "incremental",
      schedule: "hourly",
      status: "active",
    });
    expect(valid.success).toBe(true);
    expect(ConnectorInputSchema.safeParse({ name: "", source: "x" }).success).toBe(false);
  });

  it("provides stable table columns for known and generic sources", () => {
    expect(schemaForSource("Shopify").map((column) => column.name)).toContain("order_number");
    expect(schemaForSource("Demo source").map((column) => column.name)).toEqual([
      "id", "name", "status", "created_at", "updated_at",
    ]);
  });
});
