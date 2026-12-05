import { z } from "zod";

export const syncStatuses = ["active", "paused", "syncing", "failed"] as const;
export const syncModes = ["incremental", "full"] as const;

export const ConnectorInputSchema = z.object({
  name: z.string().trim().min(2).max(64),
  source: z.string().trim().min(2).max(48),
  sourceKey: z.string().trim().min(2).max(32),
  destination: z.string().trim().min(2).max(48),
  syncMode: z.enum(syncModes).default("incremental"),
  schedule: z.enum(["5 minutes", "15 minutes", "hourly", "daily"]).default("hourly"),
  status: z.enum(syncStatuses).default("active"),
});

export type ConnectorInput = z.infer<typeof ConnectorInputSchema>;
export type ConnectorRecord = ConnectorInput & {
  id: string;
  schema: SchemaColumn[];
  schemaVersion: number;
  rowCount: number;
  lastSyncAt: string | null;
  nextSyncAt: string | null;
  createdAt: string;
};

export type SchemaColumn = {
  name: string;
  type: string;
  mode: string;
  description: string;
};

export type RunRecord = {
  id: string;
  connectorId: string;
  connectorName: string;
  status: "succeeded" | "failed";
  mode: "incremental" | "full";
  startedAt: string;
  durationSeconds: number;
  rowsSynced: number;
  message: string;
  logs: string[];
};

export type DestinationRecord = {
  id: string;
  name: string;
  type: string;
  region: string;
  status: "connected" | "attention";
};

export const destinations: DestinationRecord[] = [
  { id: "dest-snowflake", name: "Snowflake · Analytics", type: "Snowflake", region: "US East", status: "connected" },
  { id: "dest-bigquery", name: "BigQuery · Marketing", type: "BigQuery", region: "US Central", status: "connected" },
  { id: "dest-redshift", name: "Redshift · Warehouse", type: "Amazon Redshift", region: "US East", status: "connected" },
  { id: "dest-databricks", name: "Databricks · Lakehouse", type: "Databricks", region: "West Europe", status: "attention" },
];

export const connectorCatalog = [
  { name: "Salesforce", key: "SF", category: "CRM", color: "#168de2", bg: "#eaf4fd", tables: 18 },
  { name: "PostgreSQL", key: "PG", category: "Database", color: "#466a99", bg: "#edf2f8", tables: 24 },
  { name: "Shopify", key: "SH", category: "E-commerce", color: "#78a842", bg: "#f0f7e8", tables: 14 },
  { name: "HubSpot", key: "HS", category: "Marketing", color: "#e87542", bg: "#fff0e8", tables: 12 },
  { name: "Stripe", key: "ST", category: "Payments", color: "#6654d9", bg: "#f0efff", tables: 16 },
  { name: "Google Ads", key: "GA", category: "Advertising", color: "#4b8cdb", bg: "#ebf3ff", tables: 9 },
  { name: "MySQL", key: "MY", category: "Database", color: "#2585a4", bg: "#eaf6f8", tables: 21 },
  { name: "Zendesk", key: "ZD", category: "Customer support", color: "#27695a", bg: "#eaf4f1", tables: 15 },
  { name: "Workday", key: "WD", category: "HR", color: "#e77c33", bg: "#fff3e9", tables: 11 },
  { name: "S3 Data Lake", key: "S3", category: "Storage", color: "#dc8b24", bg: "#fff5e8", tables: 8 },
  { name: "NetSuite", key: "NS", category: "ERP", color: "#3d73b8", bg: "#edf4fc", tables: 20 },
  { name: "Mixpanel", key: "MX", category: "Analytics", color: "#7856ca", bg: "#f2effc", tables: 10 },
];

export const sourceSchemas: Record<string, SchemaColumn[]> = {
  Salesforce: [
    { name: "id", type: "VARCHAR", mode: "PRIMARY KEY", description: "Unique record identifier" },
    { name: "account_name", type: "VARCHAR", mode: "NULLABLE", description: "Company or account name" },
    { name: "industry", type: "VARCHAR", mode: "NULLABLE", description: "Industry classification" },
    { name: "annual_revenue", type: "DECIMAL", mode: "NULLABLE", description: "Annual revenue in USD" },
    { name: "created_at", type: "TIMESTAMP", mode: "INCREMENTAL", description: "Record creation timestamp" },
    { name: "updated_at", type: "TIMESTAMP", mode: "INCREMENTAL", description: "Last record modification" },
  ],
  PostgreSQL: [
    { name: "id", type: "INTEGER", mode: "PRIMARY KEY", description: "Unique row identifier" },
    { name: "email", type: "VARCHAR", mode: "NULLABLE", description: "Customer email address" },
    { name: "full_name", type: "VARCHAR", mode: "NULLABLE", description: "Customer display name" },
    { name: "plan", type: "VARCHAR", mode: "NULLABLE", description: "Subscription tier" },
    { name: "created_at", type: "TIMESTAMP", mode: "INCREMENTAL", description: "Row creation timestamp" },
  ],
  Shopify: [
    { name: "id", type: "BIGINT", mode: "PRIMARY KEY", description: "Unique order identifier" },
    { name: "order_number", type: "INTEGER", mode: "NULLABLE", description: "Storefront order number" },
    { name: "total_price", type: "DECIMAL", mode: "NULLABLE", description: "Order total" },
    { name: "currency", type: "VARCHAR", mode: "NULLABLE", description: "ISO currency code" },
    { name: "financial_status", type: "VARCHAR", mode: "NULLABLE", description: "Payment state" },
    { name: "created_at", type: "TIMESTAMP", mode: "INCREMENTAL", description: "Order creation timestamp" },
  ],
};

export const schemaForSource = (source: string): SchemaColumn[] =>
  sourceSchemas[source] ?? [
    { name: "id", type: "VARCHAR", mode: "PRIMARY KEY", description: "Unique source record identifier" },
    { name: "name", type: "VARCHAR", mode: "NULLABLE", description: "Record name" },
    { name: "status", type: "VARCHAR", mode: "NULLABLE", description: "Current record status" },
    { name: "created_at", type: "TIMESTAMP", mode: "INCREMENTAL", description: "Record creation timestamp" },
    { name: "updated_at", type: "TIMESTAMP", mode: "INCREMENTAL", description: "Last record modification" },
  ];

export function toConnectorRecord(doc: Record<string, unknown>): ConnectorRecord {
  return {
    id: String(doc._id),
    name: String(doc.name),
    source: String(doc.source),
    sourceKey: String(doc.sourceKey),
    destination: String(doc.destination),
    syncMode: doc.syncMode === "full" ? "full" : "incremental",
    schedule: (doc.schedule as ConnectorInput["schedule"]) ?? "hourly",
    status: (doc.status as ConnectorInput["status"]) ?? "active",
    schema: (doc.schema as SchemaColumn[]) ?? [],
    schemaVersion: Number(doc.schemaVersion ?? 1),
    rowCount: Number(doc.rowCount ?? 0),
    lastSyncAt: doc.lastSyncAt ? new Date(String(doc.lastSyncAt)).toISOString() : null,
    nextSyncAt: doc.nextSyncAt ? new Date(String(doc.nextSyncAt)).toISOString() : null,
    createdAt: new Date(String(doc.createdAt ?? Date.now())).toISOString(),
  };
}

export function toRunRecord(doc: Record<string, unknown>): RunRecord {
  return {
    id: String(doc._id),
    connectorId: String(doc.connectorId),
    connectorName: String(doc.connectorName),
    status: doc.status === "failed" ? "failed" : "succeeded",
    mode: doc.mode === "full" ? "full" : "incremental",
    startedAt: new Date(String(doc.startedAt ?? Date.now())).toISOString(),
    durationSeconds: Number(doc.durationSeconds ?? 0),
    rowsSynced: Number(doc.rowsSynced ?? 0),
    message: String(doc.message ?? ""),
    logs: (doc.logs as string[]) ?? [],
  };
}
