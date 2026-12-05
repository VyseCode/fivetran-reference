"use client";

import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Database,
  Ellipsis,
  Filter,
  Gauge,
  History,
  Layers3,
  LoaderCircle,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Table2,
  Timer,
  Trash2,
  Workflow,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  connectorCatalog,
  destinations,
  type ConnectorRecord,
  type DestinationRecord,
  type RunRecord,
} from "@/lib/domain";

type View = "overview" | "connectors" | "destinations" | "schema" | "history" | "usage";
type DashboardPayload = {
  connectors: ConnectorRecord[];
  runs: RunRecord[];
  schemaChanges: Array<{
    id: string;
    connectorId: string;
    connectorName: string;
    tableName: string;
    columnName: string;
    changeType: string;
    detectedAt: string;
  }>;
  destinations: DestinationRecord[];
};
type ConnectorForm = {
  name: string;
  destination: string;
  syncMode: "incremental" | "full";
  schedule: ConnectorRecord["schedule"];
};
type RunOptions = { connector: ConnectorRecord; simulateFailure: boolean; schemaChange: boolean; mode: "incremental" | "full" };

const viewLabels: Record<View, string> = {
  overview: "Overview",
  connectors: "Connectors",
  destinations: "Destinations",
  schema: "Schema explorer",
  history: "Sync history",
  usage: "Usage & alerts",
};

function sourceStyle(source: string) {
  const found = connectorCatalog.find((item) => item.name === source);
  return found ?? { name: source, key: source.slice(0, 2).toUpperCase(), category: "Data source", color: "#526c78", bg: "#edf2f3", tables: 10 };
}

function relativeTime(value: string | null) {
  if (!value) return "Not synced yet";
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60_000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr${hours > 1 ? "s" : ""} ago`;
  return `${Math.floor(hours / 24)} day${hours >= 48 ? "s" : ""} ago`;
}

function dateTime(value: string) {
  return new Date(value).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function number(value: number) {
  return new Intl.NumberFormat("en-US").format(value);
}

function StatusChip({ status }: { status: ConnectorRecord["status"] | RunRecord["status"] }) {
  const label = status === "active" ? "Active" : status === "paused" ? "Paused" : status === "syncing" ? "Syncing" : status === "failed" ? "Failed" : "Succeeded";
  return <span className={`status-chip status-${status}`}>{label}</span>;
}

function SourceIcon({ source, large = false }: { source: string; large?: boolean }) {
  const style = sourceStyle(source);
  return <span className={`source-icon${large ? " large" : ""}`} style={{ "--icon-color": style.color, "--icon-bg": style.bg } as React.CSSProperties}>{style.key}</span>;
}

function Button({
  children,
  kind = "secondary",
  onClick,
  disabled,
  title,
}: {
  children: React.ReactNode;
  kind?: "primary" | "secondary" | "danger";
  onClick?: () => void;
  disabled?: boolean;
  title?: string;
}) {
  return <button className={`${kind}-btn`} onClick={onClick} disabled={disabled} title={title}>{children}</button>;
}

function EmptyState({ title, text }: { title: string; text: string }) {
  return <div className="empty-state"><strong>{title}</strong>{text}</div>;
}

export function DashboardApp() {
  const [view, setView] = useState<View>("overview");
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [allRuns, setAllRuns] = useState<RunRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [catalogSearch, setCatalogSearch] = useState("");
  const [schemaConnectorId, setSchemaConnectorId] = useState("");
  const [wizardOpen, setWizardOpen] = useState(false);
  const [editing, setEditing] = useState<ConnectorRecord | null>(null);
  const [wizardStep, setWizardStep] = useState(1);
  const [selectedSource, setSelectedSource] = useState("");
  const [form, setForm] = useState<ConnectorForm>({
    name: "",
    destination: destinations[0].name,
    syncMode: "incremental",
    schedule: "hourly",
  });
  const [runOptions, setRunOptions] = useState<RunOptions | null>(null);
  const [runningId, setRunningId] = useState("");
  const [selectedRun, setSelectedRun] = useState<RunRecord | null>(null);
  const [toast, setToast] = useState("");
  const [saving, setSaving] = useState(false);

  const refresh = useCallback(async () => {
    setError("");
    try {
      const [dashboardResponse, historyResponse] = await Promise.all([
        fetch("/api/dashboard", { cache: "no-store" }),
        fetch("/api/runs", { cache: "no-store" }),
      ]);
      const dashboard = await dashboardResponse.json();
      const history = await historyResponse.json();
      if (!dashboardResponse.ok) throw new Error(dashboard.error ?? "Could not load the workspace.");
      if (!historyResponse.ok) throw new Error(history.error ?? "Could not load sync history.");
      setData(dashboard);
      setAllRuns(history.runs);
      setSchemaConnectorId((current) => current || dashboard.connectors[0]?.id || "");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Something went wrong while loading.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh(); }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const connectors = useMemo(() => data?.connectors ?? [], [data]);
  const currentSchemaConnector = connectors.find((connector) => connector.id === schemaConnectorId) ?? connectors[0];
  const filteredConnectors = useMemo(() => connectors.filter((connector) => {
    const matchSearch = `${connector.name} ${connector.source} ${connector.destination}`.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === "all" || connector.status === statusFilter;
    const matchSource = sourceFilter === "all" || connector.source === sourceFilter;
    return matchSearch && matchStatus && matchSource;
  }), [connectors, search, statusFilter, sourceFilter]);
  const filteredRuns = useMemo(() => allRuns.filter((run) => {
    const matchSearch = `${run.connectorName} ${run.message} ${run.status}`.toLowerCase().includes(search.toLowerCase());
    return matchSearch && (statusFilter === "all" || run.status === statusFilter);
  }), [allRuns, search, statusFilter]);
  const totalRows = connectors.reduce((sum, connector) => sum + connector.rowCount, 0);
  const activeCount = connectors.filter((connector) => connector.status === "active").length;
  const failureCount = connectors.filter((connector) => connector.status === "failed").length;
  const successfulRuns = allRuns.filter((run) => run.status === "succeeded").length;
  const failedRuns = allRuns.filter((run) => run.status === "failed").length;
  const filteredCatalog = connectorCatalog.filter((item) => `${item.name} ${item.category}`.toLowerCase().includes(catalogSearch.toLowerCase()));

  function showToast(message: string) { setToast(message); }

  function openWizard(source = "") {
    setEditing(null);
    setSelectedSource(source);
    setWizardStep(source ? 2 : 1);
    setForm({
      name: source ? `${source} connector` : "",
      destination: destinations[0].name,
      syncMode: "incremental",
      schedule: "hourly",
    });
    setWizardOpen(true);
  }

  function openEdit(connector: ConnectorRecord) {
    setEditing(connector);
    setSelectedSource(connector.source);
    setWizardStep(2);
    setForm({
      name: connector.name,
      destination: connector.destination,
      syncMode: connector.syncMode,
      schedule: connector.schedule,
    });
    setWizardOpen(true);
  }

  async function saveConnector() {
    if (!editing && !selectedSource) {
      setWizardStep(1);
      return;
    }
    setSaving(true);
    try {
      const sourceInfo = sourceStyle(selectedSource);
      const response = await fetch(editing ? `/api/connectors/${editing.id}` : "/api/connectors", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editing ? form : {
          ...form,
          source: selectedSource,
          sourceKey: sourceInfo.key,
          status: "active",
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Could not save this connector.");
      setWizardOpen(false);
      showToast(editing ? "Connector settings saved." : `${selectedSource} connector added.`);
      await refresh();
      setView("connectors");
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : "Unable to save connector.");
    } finally {
      setSaving(false);
    }
  }

  async function togglePause(connector: ConnectorRecord) {
    const status = connector.status === "paused" ? "active" : "paused";
    try {
      const response = await fetch(`/api/connectors/${connector.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Could not update connector status.");
      showToast(status === "paused" ? "Connector paused." : "Connector resumed.");
      await refresh();
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : "Status update failed.");
    }
  }

  async function removeConnector(connector: ConnectorRecord) {
    if (!window.confirm(`Delete “${connector.name}” and its local sync history?`)) return;
    try {
      const response = await fetch(`/api/connectors/${connector.id}`, { method: "DELETE" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Could not delete connector.");
      showToast("Connector and its local history deleted.");
      await refresh();
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : "Delete failed.");
    }
  }

  async function performSync() {
    if (!runOptions) return;
    const options = runOptions;
    setRunningId(options.connector.id);
    try {
      const response = await fetch(`/api/connectors/${options.connector.id}/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: options.mode,
          simulateFailure: options.simulateFailure,
          schemaChange: options.schemaChange,
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Could not start sync.");
      setRunOptions(null);
      setSelectedRun(payload.run as RunRecord);
      await refresh();
      showToast(payload.run.status === "failed" ? "Demo sync failed. Review the run log." : "Sync completed successfully.");
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : "Sync failed.");
    } finally {
      setRunningId("");
    }
  }

  function openRunConfig(connector: ConnectorRecord) {
    setRunOptions({ connector, simulateFailure: false, schemaChange: false, mode: connector.syncMode });
  }

  function connectorTable(rows: ConnectorRecord[]) {
    if (loading) return <div className="empty-state"><LoaderCircle size={17} className="animate-spin" />Loading connections…</div>;
    if (!rows.length) return <EmptyState title="No connectors found" text="Add a data source or adjust your filters." />;
    return <div className="table-wrap">
      <table>
        <thead><tr><th>Connector</th><th>Status</th><th>Destination</th><th>Last sync</th><th>Rows</th><th>Schedule</th><th>Latency</th><th aria-label="Actions" /></tr></thead>
        <tbody>{rows.map((connector) => (
          <tr key={connector.id}>
            <td><div className="connector-cell"><SourceIcon source={connector.source} /><div><div className="connector-name">{connector.name}</div><div className="connector-type">{connector.source} · {sourceStyle(connector.source).category}</div></div></div></td>
            <td><StatusChip status={connector.status} /></td>
            <td>{connector.destination}</td>
            <td>{relativeTime(connector.lastSyncAt)}</td>
            <td>{number(connector.rowCount)}</td>
            <td>{connector.schedule}</td>
            <td><span className="latency-chip">{connector.status === "failed" ? "—" : `${12 + connector.name.length * 3}s`}</span></td>
            <td><div className="toolbar">
              <button className="table-action" title={connector.status === "paused" ? "Resume connector" : "Pause connector"} aria-label={connector.status === "paused" ? "Resume connector" : "Pause connector"} onClick={() => void togglePause(connector)}>{connector.status === "paused" ? <Play size={14} /> : <Pause size={14} />}</button>
              <button className="table-action" title="Configure connector" aria-label="Configure connector" onClick={() => openEdit(connector)}><Settings size={14} /></button>
              <button className="table-action" title="Run sync" aria-label="Run sync" onClick={() => openRunConfig(connector)} disabled={connector.status === "paused" || runningId === connector.id}>{runningId === connector.id ? <LoaderCircle size={14} className="animate-spin" /> : <RefreshCw size={14} />}</button>
            </div></td>
          </tr>
        ))}</tbody>
      </table>
    </div>;
  }

  function runTable(rows: RunRecord[]) {
    if (!rows.length) return <EmptyState title="No sync runs yet" text="Runs appear here after a connector completes its first sync." />;
    return <div className="table-wrap"><table>
      <thead><tr><th>Connector</th><th>Started</th><th>Status</th><th>Mode</th><th>Rows synced</th><th>Duration</th><th>Message</th><th /></tr></thead>
      <tbody>{rows.map((run) => <tr key={run.id}>
        <td><div className="connector-cell"><SourceIcon source={connectors.find((c) => c.name === run.connectorName)?.source ?? run.connectorName} /><span className="connector-name">{run.connectorName}</span></div></td>
        <td>{dateTime(run.startedAt)}</td>
        <td><StatusChip status={run.status} /></td>
        <td>{run.mode}</td>
        <td>{number(run.rowsSynced)}</td>
        <td>{run.durationSeconds}s</td>
        <td>{run.message}</td>
        <td><button className="secondary-btn" style={{ minHeight: 27, padding: "0 8px" }} onClick={() => setSelectedRun(run)}>Details</button></td>
      </tr>)}</tbody>
    </table></div>;
  }

  function renderOverview() {
    return <>
      <div className="summary-grid">
        <div className="stat-card"><div className="stat-title">Active connectors <Workflow size={15} /></div><div className="stat-value"><strong>{activeCount}</strong><span className="trend">of {connectors.length} total</span></div><div className="stat-foot">{failureCount ? `${failureCount} need attention` : "All connections healthy"}</div></div>
        <div className="stat-card"><div className="stat-title">Rows synced <ArrowDown size={15} /></div><div className="stat-value"><strong>{number(totalRows)}</strong><span className="trend">+8.4%</span></div><div className="stat-foot">Across all destinations</div></div>
        <div className="stat-card"><div className="stat-title">Syncs today <Activity size={15} /></div><div className="stat-value"><strong>{allRuns.length}</strong><span className="trend">{successfulRuns} succeeded</span></div><div className="stat-foot">{failedRuns} failed · last 24 hours</div></div>
        <div className="stat-card"><div className="stat-title">Avg. sync time <Timer size={15} /></div><div className="stat-value"><strong>42s</strong><span className="trend">−12%</span></div><div className="stat-foot">Compared to last 7 days</div></div>
      </div>
      <div className="section-grid">
        <section className="panel">
          <div className="panel-header"><div><div className="panel-title">Your connectors</div><div className="panel-subtitle">Monitor and manage your data pipelines</div></div><button className="secondary-btn" onClick={() => setView("connectors")}>View all <ArrowRight size={13} /></button></div>
          {connectorTable(connectors.slice(0, 5))}
        </section>
        <div className="panel">
          <div className="panel-header"><div><div className="panel-title">Monthly usage</div><div className="panel-subtitle">CURRENT BILLING PERIOD</div></div><button className="table-action" aria-label="Usage details" onClick={() => setView("usage")}><Ellipsis size={17} /></button></div>
          <div className="usage-body"><div className="usage-number">{number(Math.round(totalRows / 1000))}<span> / 120K MAR</span></div><div className="progress-track"><div className="progress-fill" style={{ width: `${Math.min(96, Math.max(7, totalRows / 1200))}%` }} /></div><div className="usage-labels"><span>0 rows</span><span>120K MAR</span></div><div className="usage-legend"><span className="legend-dot" />Monthly Active Rows <span style={{ color: "#9aa3a9", marginLeft: "auto" }}>Resets in 12 days</span></div></div>
        </div>
      </div>
      <div className="section-grid">
        <section className="panel">
          <div className="panel-header"><div><div className="panel-title">Recent sync activity</div><div className="panel-subtitle">Latest runs across your workspace</div></div><button className="secondary-btn" onClick={() => setView("history")}>Sync history <ArrowRight size={13} /></button></div>
          {runTable(allRuns.slice(0, 4))}
        </section>
        <section className="panel">
          <div className="panel-header"><div><div className="panel-title">Alerts & changes</div><div className="panel-subtitle">Things that may need your attention</div></div><button className="table-action" aria-label="View all alerts" onClick={() => setView("usage")}><ChevronRight size={16} /></button></div>
          <div style={{ padding: "0 16px 9px" }}>
            {failureCount > 0 && connectors.filter((connector) => connector.status === "failed").map((connector) => <div className="alert-row" key={connector.id}><span className="alert-icon red"><AlertTriangle size={14} /></span><div className="alert-copy"><strong>{connector.name} sync failed</strong>Check the run log and retry the fixture sync.</div><span className="alert-time">Now</span></div>)}
            {(data?.schemaChanges ?? []).slice(0, 2).map((change) => <div className="alert-row" key={change.id}><span className="alert-icon"><Sparkles size={14} /></span><div className="alert-copy"><strong>Schema updated · {change.connectorName}</strong>Added {change.columnName} to {change.tableName}.</div><span className="alert-time">{relativeTime(change.detectedAt)}</span></div>)}
            {!failureCount && !data?.schemaChanges.length && <div className="alert-row"><span className="alert-icon"><ShieldCheck size={14} /></span><div className="alert-copy"><strong>You’re all caught up</strong>New syncs and schema changes will show here.</div></div>}
          </div>
        </section>
      </div>
    </>;
  }

  function renderConnectorPage() {
    return <>
      <div className="panel" style={{ marginBottom: 20 }}>
        <div className="panel-header"><div><div className="panel-title">Connections</div><div className="panel-subtitle">Configure and monitor your data pipelines</div></div><div className="toolbar">
          <label className="search-box"><Search size={14} /><input placeholder="Search connectors" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          <select className="filter-select" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by status"><option value="all">All statuses</option><option value="active">Active</option><option value="paused">Paused</option><option value="failed">Failed</option></select>
          <select className="filter-select" value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value)} aria-label="Filter by source"><option value="all">All sources</option>{[...new Set(connectors.map((connector) => connector.source))].map((source) => <option key={source}>{source}</option>)}</select>
        </div></div>
        {connectorTable(filteredConnectors)}
      </div>
      <div className="catalog-heading"><h2>Explore connectors</h2><span style={{ color: "#89949c", fontSize: 11 }}>Popular data sources · local demo catalog</span></div>
      <div className="panel">
        <div className="panel-header"><div className="toolbar"><label className="search-box"><Search size={14} /><input placeholder="Search demo connectors" value={catalogSearch} onChange={(event) => setCatalogSearch(event.target.value)} /></label><span className="latency-chip"><Filter size={12} /> Popular</span></div><span style={{ color: "#88939b", fontSize: 11 }}>{filteredCatalog.length} of {connectorCatalog.length} shown</span></div>
        <div style={{ padding: "0 16px 17px" }}><div className="catalog-grid">{filteredCatalog.map((item) => <button className="catalog-card" key={item.name} onClick={() => openWizard(item.name)}>
          <SourceIcon source={item.name} large /><span className="catalog-meta"><span className="connector-name">{item.name}</span><span className="catalog-category">{item.category} · {item.tables} tables</span></span><span className="catalog-plus"><Plus size={14} /></span>
        </button>)}</div></div>
      </div>
    </>;
  }

  function renderDestinations() {
    return <>
      <div className="catalog-heading" style={{ marginTop: 0 }}><h2>Connected destinations</h2><Button kind="secondary" onClick={() => showToast("Demo destination setup is managed locally.")}><Plus size={14} /> Add destination</Button></div>
      <div className="catalog-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))" }}>
        {(data?.destinations ?? destinations).map((destination) => {
          const mapped = connectors.filter((connector) => connector.destination === destination.name);
          return <div className="destination-card" key={destination.id}>
            <div className="connector-cell"><span className="source-icon" style={{ "--icon-bg": "#edf4fc", "--icon-color": "#4b73a5" } as React.CSSProperties}>{destination.type.slice(0, 2).toUpperCase()}</span><div><div className="connector-name">{destination.name}</div><div className="connector-type">{destination.type}</div></div></div>
            <p>Demo warehouse · {destination.region}</p>
            <div className="destination-meta"><span className={`status-chip ${destination.status === "connected" ? "status-active" : "status-warning"}`}>{destination.status === "connected" ? "Connected" : "Review setup"}</span><span>{mapped.length} connector{mapped.length === 1 ? "" : "s"}</span></div>
            <div style={{ borderTop: "1px solid #eef0f1", marginTop: 14, paddingTop: 11 }}>
              {mapped.length ? mapped.map((connector) => <div key={connector.id} className="connector-cell" style={{ marginBottom: 7 }}><SourceIcon source={connector.source} /><span className="connector-name">{connector.name}</span></div>) : <span style={{ color: "#909ba2", fontSize: 11 }}>No connectors mapped yet</span>}
            </div>
          </div>;
        })}
      </div>
      <div className="alert-banner" style={{ marginTop: 18 }}><ShieldCheck size={14} /> Destinations are local demo profiles. No warehouse credentials or external connections are configured.</div>
    </>;
  }

  function renderSchema() {
    return <>
      <section className="panel">
        <div className="panel-header"><div><div className="panel-title">Schema explorer</div><div className="panel-subtitle">Browse replicated tables and source columns</div></div><div className="toolbar">
          <select className="filter-select" value={schemaConnectorId} onChange={(event) => setSchemaConnectorId(event.target.value)} aria-label="Select connector">{connectors.map((connector) => <option key={connector.id} value={connector.id}>{connector.name}</option>)}</select>
          {currentSchemaConnector && <span className="latency-chip"><Database size={12} /> {currentSchemaConnector.destination}</span>}
        </div></div>
        {!currentSchemaConnector ? <EmptyState title="No connector selected" text="Create a connector to inspect its demo schema." /> : <>
            <div style={{ alignItems: "center", borderBottom: "1px solid #eef0f1", display: "flex", gap: 12, padding: "13px 17px" }}>
            <SourceIcon source={currentSchemaConnector.source} large /><div style={{ flex: 1 }}><div className="connector-name">{currentSchemaConnector.source.toLowerCase()}_records</div><div className="connector-type">{currentSchemaConnector.name} · {currentSchemaConnector.schema.length} columns · schema v{currentSchemaConnector.schemaVersion}</div></div>
            <span className="latency-chip"><Table2 size={12} /> {number(currentSchemaConnector.rowCount)} rows</span><StatusChip status={currentSchemaConnector.status} />
          </div>
          <div className="table-wrap"><table className="schema-table">
            <thead><tr><th>Column</th><th>Type</th><th>Mode</th><th>Description</th><th>Change history</th></tr></thead>
            <tbody>{currentSchemaConnector.schema.map((column) => {
              const changed = data?.schemaChanges.some((event) => event.connectorId === currentSchemaConnector.id && event.columnName === column.name);
              return <tr key={column.name}><td className="connector-name">{column.name}</td><td><code>{column.type}</code></td><td><span className="latency-chip">{column.mode}</span></td><td>{column.description}</td><td>{changed ? <span className="status-chip status-active">Added recently</span> : <span style={{ color: "#a1aaaf" }}>—</span>}</td></tr>;
            })}</tbody>
          </table></div>
        </>}
      </section>
      <section className="panel history-panel">
        <div className="panel-header"><div><div className="panel-title">Recent schema changes</div><div className="panel-subtitle">Tracked changes from simulated sync runs</div></div><Layers3 size={16} color="#829098" /></div>
        {(data?.schemaChanges.length ?? 0) ? <div className="table-wrap"><table><thead><tr><th>Connector</th><th>Table</th><th>Column</th><th>Change</th><th>Detected</th></tr></thead><tbody>{data?.schemaChanges.map((change) => <tr key={change.id}><td>{change.connectorName}</td><td>{change.tableName}</td><td><code>{change.columnName}</code></td><td><span className="status-chip status-active">{change.changeType}</span></td><td>{dateTime(change.detectedAt)}</td></tr>)}</tbody></table></div> : <EmptyState title="No schema changes recorded" text="Try a sync with “Include demo schema change” enabled to explore change history." />}
      </section>
    </>;
  }

  function renderHistory() {
    return <section className="panel">
      <div className="panel-header"><div><div className="panel-title">Sync history</div><div className="panel-subtitle">Detailed record of sync activity and outcomes</div></div><div className="toolbar">
        <label className="search-box"><Search size={14} /><input placeholder="Search history" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <select className="filter-select" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter sync status"><option value="all">All outcomes</option><option value="succeeded">Succeeded</option><option value="failed">Failed</option></select>
        <Button kind="secondary" onClick={() => void refresh()}><RefreshCw size={13} /> Refresh</Button>
      </div></div>
      {runTable(filteredRuns)}
    </section>;
  }

  function renderUsage() {
    const bars = [26, 42, 34, 57, 48, 77, 63, 90, 68, 84, 100, 72, 91, 62];
    return <>
      <div className="summary-grid">
        <div className="stat-card"><div className="stat-title">Monthly active rows <Gauge size={15} /></div><div className="stat-value"><strong>{number(totalRows)}</strong></div><div className="stat-foot">of 120,000 included MAR</div></div>
        <div className="stat-card"><div className="stat-title">Successful syncs <Check size={15} /></div><div className="stat-value"><strong>{successfulRuns}</strong><span className="trend">healthy</span></div><div className="stat-foot">Across your workspace</div></div>
        <div className="stat-card"><div className="stat-title">Failed syncs <AlertTriangle size={15} /></div><div className="stat-value"><strong>{failedRuns}</strong></div><div className="stat-foot">Retry available for all demo failures</div></div>
        <div className="stat-card"><div className="stat-title">Schema changes <Layers3 size={15} /></div><div className="stat-value"><strong>{data?.schemaChanges.length ?? 0}</strong></div><div className="stat-foot">Recorded in local history</div></div>
      </div>
      <div className="section-grid">
        <section className="panel">
          <div className="panel-header"><div><div className="panel-title">Monthly active rows</div><div className="panel-subtitle">Synthetic usage trend · last 14 days</div></div><span className="latency-chip">THIS MONTH</span></div>
          <div style={{ alignItems: "end", borderBottom: "1px solid #edf0f1", display: "flex", gap: 9, height: 190, margin: "8px 18px 0", paddingBottom: 0 }}>{bars.map((height, index) => <div key={index} title={`${height * 105} rows`} style={{ alignItems: "end", background: "#eef5f3", borderRadius: "4px 4px 0 0", display: "flex", flex: 1, height: "100%" }}><div style={{ background: index === bars.length - 1 ? "#00a88f" : "#7bc9bb", borderRadius: "4px 4px 0 0", height: `${height}%`, width: "100%" }} /></div>)}</div>
          <div style={{ color: "#929da4", display: "flex", fontSize: 10, justifyContent: "space-between", padding: "9px 18px 15px" }}><span>Mar 1</span><span>Mar 7</span><span>Mar 14</span><span>Today</span></div>
        </section>
        <section className="panel">
          <div className="panel-header"><div><div className="panel-title">Usage by source</div><div className="panel-subtitle">Rows currently in local destinations</div></div></div>
          <div style={{ padding: "0 17px 17px" }}>{connectors.length ? connectors.map((connector) => <div key={connector.id} style={{ margin: "12px 0" }}><div className="destination-meta"><span className="connector-cell"><SourceIcon source={connector.source} />{connector.source}</span><strong style={{ color: "#45525a", fontSize: 11 }}>{number(connector.rowCount)} rows</strong></div><div className="progress-track" style={{ height: 5, marginTop: 7 }}><div className="progress-fill" style={{ width: `${totalRows ? Math.max(4, connector.rowCount / totalRows * 100) : 0}%` }} /></div></div>) : <EmptyState title="No usage yet" text="Add connectors to see usage analytics." />}</div>
        </section>
      </div>
      <section className="panel">
        <div className="panel-header"><div><div className="panel-title">Workspace alerts</div><div className="panel-subtitle">Operational status and schema notifications</div></div></div>
        <div style={{ padding: "0 17px 12px" }}>
          {failureCount > 0 ? connectors.filter((connector) => connector.status === "failed").map((connector) => <div className="alert-row" key={connector.id}><span className="alert-icon red"><AlertTriangle size={14} /></span><div className="alert-copy"><strong>{connector.name} needs a retry</strong>Demo run failed before any destination rows were changed.</div><Button kind="secondary" onClick={() => openRunConfig(connector)}>Retry <RefreshCw size={12} /></Button></div>) : <div className="alert-row"><span className="alert-icon"><ShieldCheck size={14} /></span><div className="alert-copy"><strong>No failed connectors</strong>All configured demo pipelines are healthy.</div><span className="alert-time">Current</span></div>}
          {(data?.schemaChanges ?? []).map((change) => <div className="alert-row" key={change.id}><span className="alert-icon"><Sparkles size={14} /></span><div className="alert-copy"><strong>Schema change · {change.connectorName}</strong>{change.columnName} was added to {change.tableName}.</div><span className="alert-time">{relativeTime(change.detectedAt)}</span></div>)}
        </div>
      </section>
      <div className="alert-banner" style={{ marginTop: 16 }}><ShieldCheck size={14} /> Usage, billing labels, and analytics here are illustrative only; they do not represent a Fivetran account or billable activity.</div>
    </>;
  }

  const viewIcon = (item: View) => {
    const props = { size: 15, strokeWidth: 1.8 };
    if (item === "overview") return <Activity {...props} />;
    if (item === "connectors") return <Workflow {...props} />;
    if (item === "destinations") return <Database {...props} />;
    if (item === "schema") return <Table2 {...props} />;
    if (item === "history") return <History {...props} />;
    return <Gauge {...props} />;
  };

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark">f</span><span className="brand-name">Fivetran</span></div>
      <button className="workspace-switch" onClick={() => showToast("Demo workspace · local only")}><span className="workspace-icon">AC</span><span className="workspace-label">Acme Analytics</span><ChevronDown size={14} color="#849098" /></button>
      <div className="nav-caption">Workspace</div>
      {(["overview", "connectors", "destinations"] as View[]).map((item) => <button key={item} className={`nav-link${view === item ? " active" : ""}`} onClick={() => { setView(item); setSearch(""); setStatusFilter("all"); setSourceFilter("all"); }}>{viewIcon(item)}{viewLabels[item]}{item === "connectors" && <span className="nav-badge">{connectors.length}</span>}</button>)}
      <div className="nav-caption" style={{ marginTop: 20 }}>Monitor</div>
      {(["schema", "history", "usage"] as View[]).map((item) => <button key={item} className={`nav-link${view === item ? " active" : ""}`} onClick={() => { setView(item); setSearch(""); setStatusFilter("all"); setSourceFilter("all"); }}>{viewIcon(item)}{viewLabels[item]}{item === "history" && <span className="nav-badge">{allRuns.length}</span>}</button>)}
      <div className="sidebar-bottom">
        <button className="nav-link" onClick={() => showToast("Help center is not connected in this local demo.")}><CircleHelp size={15} />Help center</button>
        <div className="profile-row"><span className="avatar">AC</span><span className="profile-meta"><strong>Alex Chen</strong>Workspace admin</span><Ellipsis size={17} color="#829098" /></div>
      </div>
    </aside>
    <div className="main-wrap">
      <header className="topbar"><div className="crumbs"><span>Acme Analytics</span><ChevronRight size={13} /><strong>{viewLabels[view]}</strong></div><div className="top-actions"><span className="latency-chip"><span className="legend-dot" /> All systems operational</span><button className="icon-button" aria-label="Notifications" onClick={() => setView("usage")}><Bell size={16} /><span className="notification-dot" /></button><button className="icon-button" aria-label="Help" onClick={() => showToast("Fivetran reference · synthetic local data only.")}><CircleHelp size={16} /></button></div></header>
      <main className="main-content">
        {error && <div className="alert-banner" role="alert"><AlertTriangle size={15} />{error}<button className="table-action" style={{ marginLeft: "auto" }} onClick={() => void refresh()}>Retry</button></div>}
        <div className="page-heading"><div><div className="eyebrow">ACME ANALYTICS / {viewLabels[view].toUpperCase()}</div><h1>{view === "overview" ? "Good morning, Alex" : viewLabels[view]}</h1><p className="subtitle">{view === "overview" ? "Here’s what’s happening with your data today." : view === "connectors" ? "Manage the connections moving data into your warehouse." : view === "destinations" ? "Review the destinations available to your workspace." : view === "schema" ? "Inspect tables, columns, and the history of schema updates." : view === "history" ? "Review sync outcomes and inspect connector run logs." : "Understand demo usage, sync health, and workspace alerts."}</p></div><div className="toolbar">{view === "overview" && <Button onClick={() => openWizard()} kind="primary"><Plus size={15} /> Add connector</Button>}{view === "connectors" && <Button onClick={() => openWizard()} kind="primary"><Plus size={15} /> Add connector</Button>}{view !== "overview" && view !== "connectors" && <Button kind="secondary" onClick={() => void refresh()}><RefreshCw size={13} /> Refresh data</Button>}</div></div>
        {view === "overview" && renderOverview()}
        {view === "connectors" && renderConnectorPage()}
        {view === "destinations" && renderDestinations()}
        {view === "schema" && renderSchema()}
        {view === "history" && renderHistory()}
        {view === "usage" && renderUsage()}
        <div style={{ color: "#a0a9ae", fontSize: 10, marginTop: 24, textAlign: "center" }}>Fivetran-style local reference · All connector runs use synthetic fixtures. No external systems are connected.</div>
      </main>
    </div>

    {wizardOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setWizardOpen(false); }}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="wizard-title">
        <div className="modal-header"><div><h2 id="wizard-title">{editing ? "Configure connector" : "Set up a connector"}</h2><p>{editing ? `Update settings for ${editing.name}.` : "Connect a source to a destination in a few steps."}</p></div><button className="icon-button" aria-label="Close dialog" onClick={() => setWizardOpen(false)}><X size={17} /></button></div>
        <div className="modal-body">
          <div className="stepper"><span className={`step-dot${wizardStep >= 1 ? " active" : ""}`}>{wizardStep > 1 ? <Check size={12} /> : "1"}</span><span className={`step-label${wizardStep === 1 ? " active" : ""}`}>Source</span><span className="step-line" /><span className={`step-dot${wizardStep >= 2 ? " active" : ""}`}>2</span><span className={`step-label${wizardStep === 2 ? " active" : ""}`}>Destination</span><span className="step-line" /><span className={`step-dot${wizardStep >= 3 ? " active" : ""}`}>3</span><span className={`step-label${wizardStep === 3 ? " active" : ""}`}>Sync setup</span></div>
          {wizardStep === 1 && <><div style={{ marginBottom: 12 }}><label className="search-box"><Search size={14} /><input placeholder="Search connectors" value={catalogSearch} onChange={(event) => setCatalogSearch(event.target.value)} /></label></div><div className="catalog-grid" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>{filteredCatalog.slice(0, 8).map((item) => <button className="catalog-card" key={item.name} style={{ minHeight: 65 }} onClick={() => { setSelectedSource(item.name); setForm((current) => ({ ...current, name: `${item.name} connector` })); setWizardStep(2); }}><SourceIcon source={item.name} /><span className="catalog-meta"><span className="connector-name">{item.name}</span><span className="catalog-category">{item.category}</span></span><ChevronRight size={14} color="#87939a" /></button>)}</div></>}
          {wizardStep === 2 && <div className="form-grid">
            {!editing && <div className="field full"><label>Source</label><div className="workspace-switch" style={{ margin: 0 }}><SourceIcon source={selectedSource} /><span className="workspace-label">{selectedSource}</span><button className="table-action" onClick={() => setWizardStep(1)}>Change</button></div></div>}
            <div className="field full"><label htmlFor="connector-name">Connector name</label><input id="connector-name" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder="e.g. Salesforce Production" /></div>
            <div className="field full"><label htmlFor="destination-select">Destination</label><select id="destination-select" value={form.destination} onChange={(event) => setForm((current) => ({ ...current, destination: event.target.value }))}>{destinations.filter((destination) => destination.status === "connected").map((destination) => <option key={destination.id}>{destination.name}</option>)}</select></div>
            <div className="field full"><div className="alert-banner" style={{ margin: "2px 0 0" }}><ShieldCheck size={14} />Uses a local demo destination profile. Credentials are not requested or stored.</div></div>
          </div>}
          {wizardStep === 3 && <div className="form-grid">
            <div className="field full"><label htmlFor="sync-mode">Sync mode</label><select id="sync-mode" value={form.syncMode} onChange={(event) => setForm((current) => ({ ...current, syncMode: event.target.value as ConnectorForm["syncMode"] }))}><option value="incremental">Incremental · sync changed rows</option><option value="full">Full refresh · rebuild from fixture</option></select></div>
            <div className="field full"><label htmlFor="sync-schedule">Sync schedule</label><select id="sync-schedule" value={form.schedule} onChange={(event) => setForm((current) => ({ ...current, schedule: event.target.value as ConnectorRecord["schedule"] }))}><option value="5 minutes">Every 5 minutes</option><option value="15 minutes">Every 15 minutes</option><option value="hourly">Hourly</option><option value="daily">Daily</option></select></div>
            <div className="field full"><div className="drawer-grid"><div className="drawer-stat"><span>Source schema</span><strong>{sourceStyle(selectedSource).tables} demo tables</strong></div><div className="drawer-stat"><span>Data handling</span><strong>Fixed synthetic fixture</strong></div><div className="drawer-stat"><span>Destination</span><strong>{form.destination}</strong></div><div className="drawer-stat"><span>Next scheduled sync</span><strong>{form.schedule}</strong></div></div></div>
          </div>}
          <div className="modal-footer">{editing && <Button kind="danger" onClick={() => { setWizardOpen(false); void removeConnector(editing); }}><Trash2 size={13} /> Delete</Button>}{wizardStep > (editing ? 2 : 1) && <Button onClick={() => setWizardStep((step) => step - 1)}>Back</Button>}{wizardStep === 2 && <Button kind="primary" onClick={() => setWizardStep(3)} disabled={!form.name.trim()}>Continue <ArrowRight size={13} /></Button>}{wizardStep === 3 && <Button kind="primary" onClick={() => void saveConnector()} disabled={saving}>{saving ? <LoaderCircle size={13} className="animate-spin" /> : <Check size={13} />}{saving ? "Saving…" : editing ? "Save settings" : "Create connector"}</Button>}</div>
        </div>
      </section>
    </div>}

    {runOptions && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setRunOptions(null); }}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="sync-title" style={{ maxWidth: 500 }}>
        <div className="modal-header"><div><h2 id="sync-title">Run a demo sync</h2><p>{runOptions.connector.name} → {runOptions.connector.destination}</p></div><button className="icon-button" aria-label="Close dialog" onClick={() => setRunOptions(null)}><X size={17} /></button></div>
        <div className="modal-body">
          <div className="alert-banner"><ShieldCheck size={14} />Runs against fixed local fixture data only. No source or destination connection is attempted.</div>
          <div className="field"><label htmlFor="run-mode">Sync mode</label><select id="run-mode" value={runOptions.mode} onChange={(event) => setRunOptions((current) => current ? { ...current, mode: event.target.value as RunOptions["mode"] } : current)}><option value="incremental">Incremental · idempotent merge</option><option value="full">Full refresh · same fixed rows</option></select></div>
          <label className="alert-row" style={{ cursor: "pointer", marginTop: 12 }}><input type="checkbox" checked={runOptions.schemaChange} onChange={(event) => setRunOptions((current) => current ? { ...current, schemaChange: event.target.checked } : current)} /><span className="alert-copy"><strong>Include demo schema change</strong>Add a synthetic sync_batch_id column and record it in schema history.</span></label>
          <label className="alert-row" style={{ cursor: "pointer" }}><input type="checkbox" checked={runOptions.simulateFailure} onChange={(event) => setRunOptions((current) => current ? { ...current, simulateFailure: event.target.checked } : current)} /><span className="alert-copy"><strong>Simulate a failed sync</strong>Record a fixture validation error without changing destination rows; retry afterward.</span></label>
          <div className="modal-footer"><Button onClick={() => setRunOptions(null)}>Cancel</Button><Button kind="primary" onClick={() => void performSync()} disabled={!!runningId}>{runningId ? <LoaderCircle size={13} className="animate-spin" /> : <RefreshCw size={13} />}{runningId ? "Running…" : runOptions.simulateFailure ? "Run failure scenario" : "Run sync now"}</Button></div>
        </div>
      </section>
    </div>}

    {selectedRun && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedRun(null); }}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="run-detail-title" style={{ maxWidth: 560 }}>
        <div className="modal-header"><div><h2 id="run-detail-title">Sync run details</h2><p>{selectedRun.connectorName} · {dateTime(selectedRun.startedAt)}</p></div><button className="icon-button" aria-label="Close dialog" onClick={() => setSelectedRun(null)}><X size={17} /></button></div>
        <div className="modal-body">
          <div className="drawer-grid"><div className="drawer-stat"><span>Outcome</span><StatusChip status={selectedRun.status} /></div><div className="drawer-stat"><span>Sync mode</span><strong>{selectedRun.mode}</strong></div><div className="drawer-stat"><span>Rows synced</span><strong>{number(selectedRun.rowsSynced)}</strong></div><div className="drawer-stat"><span>Duration</span><strong>{selectedRun.durationSeconds}s</strong></div></div>
          <div className="panel-title" style={{ marginTop: 18 }}>Run log</div><div className="code-box">{selectedRun.logs.map((line, index) => `${String(index + 1).padStart(2, "0")}  ${line}`).join("\n")}</div>
          <div className="modal-footer"><Button onClick={() => setSelectedRun(null)}>Close</Button>{selectedRun.status === "failed" && connectors.find((connector) => connector.name === selectedRun.connectorName) && <Button kind="primary" onClick={() => { const connector = connectors.find((item) => item.name === selectedRun.connectorName); setSelectedRun(null); if (connector) openRunConfig(connector); }}><RefreshCw size={13} /> Retry sync</Button>}</div>
        </div>
      </section>
    </div>}
    {toast && <div role="status" className="toast">{toast}</div>}
  </div>;
}
