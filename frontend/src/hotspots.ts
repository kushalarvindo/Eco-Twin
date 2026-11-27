import data from "./campus-geographic.json";

export const hotspotModes = {
  heatmap: "Campus issue heatmap",
  issues: "All open issues",
  waste: "Waste reports",
  water: "Water reports",
  energy: "Energy reports",
  footprint: "Building footprint",
  height: "Building height",
  solar: "Solar rooftop potential",
} as const;

function ringArea(points: number[][]) {
  const twiceArea = points.reduce((sum, a, i) => {
    const b = points[(i + 1) % points.length];
    return sum + a[0] * b[1] - b[0] * a[1];
  }, 0);
  return Math.abs(twiceArea) * 18; // Coordinates use six metres per unit.
}

export function footprintArea(points: number[][], holes?: number[][][]) {
  const holeArea = holes?.reduce((sum, h) => sum + ringArea(h), 0) ?? 0;
  return Math.max(0, ringArea(points) - holeArea);
}

export function hotspotLayer(mode: string, counts: Record<string, number>) {
  if (!Object.prototype.hasOwnProperty.call(hotspotModes, mode)) return null;
  const area = mode === "footprint";
  const height = mode === "height";
  const solar = mode === "solar";
  const cuts = area
    ? [500, 1000, 2000]
    : height
      ? [7, 10, 15]
      : solar
        ? [25, 55, 100]
        : [1, 3, 6];
  const labels = area
    ? ["<500", "500–<1,000", "1,000–<2,000", "≥2,000"]
    : height
      ? ["<7", "7–<10", "10–<15", "≥15"]
      : solar
        ? ["<25", "25–<55", "55–<100", "≥100"]
        : ["0", "1–2", "3–5", "6+"];
  const colors =
    mode === "heatmap"
      ? ["#387747", "#eab308", "#ea580c", "#dc2626"]
      : ["#e4e8df", "#ffc66b", "#e96536", "#952445"];
  const bins = labels.map((label, i) => ({
    label,
    color: colors[i],
    count: 0,
  }));
  const unit = area ? "m²" : height ? "m" : solar ? "kWp" : "reports";
  const rows = data.buildings
    .map((b) => {
      const areaM2 = footprintArea(
        b.points,
        (b as { holes?: number[][][] }).holes,
      );
      const value = area
        ? areaM2
        : height
          ? b.height_m
          : solar
            ? Math.round(areaM2 * 0.6 * 0.18 * 10) / 10
            : (counts[b.id] ?? 0);
      const bin = cuts.filter((c) => value >= c).length;
      bins[bin].count++;
      return {
        id: b.id,
        name: b.name,
        value,
        color: colors[bin],
        label: solar
          ? `${value.toLocaleString(undefined, { maximumFractionDigits: 1 })} kWp (~${Math.round(value * 4.8)} kWh/day)`
          : value.toLocaleString(undefined, {
              maximumFractionDigits: height ? 1 : 0,
            }) +
            " " +
            unit,
      };
    })
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  return {
    title: hotspotModes[mode as keyof typeof hotspotModes],
    unit,
    bins,
    rows,
    byId: new Map(rows.map((r) => [r.id, r])),
    note: area
      ? "Ground area enclosed by each OpenStreetMap building outline."
      : height
        ? "Estimated heights use mapped floor counts or a default height."
        : solar
          ? "Rooftop solar capacity potential derived from mapped footprint area assuming 60% usable rooftop space and 180 Wp/m² panel rating. Campus total installed capacity is 500 kWp."
          : "Counts open reports at mapped buildings opened during the selected period and visible to you. Zero means no matching report in this set.",
  };
}
export type Hotspots = ReturnType<typeof hotspotLayer>;
