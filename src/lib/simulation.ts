export function fixtureTargetForSource(source: string) {
  let hash = 0;
  for (const character of source.toLowerCase()) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }
  return 2_500 + (hash % 7_500);
}

export function mergedFixtureRowCount(_existingCount: number, fixtureTarget: number) {
  return Math.max(0, Math.floor(fixtureTarget));
}

export function changedFixtureRows(mode: "incremental" | "full", fixtureTarget: number) {
  const target = Math.max(0, Math.floor(fixtureTarget));
  return mode === "full" ? target : Math.max(12, Math.min(target, Math.round(target * 0.036)));
}
