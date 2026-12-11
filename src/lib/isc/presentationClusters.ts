export interface GridCluster<T> {
  key: string;
  lat: number;
  long: number;
  rows: T[];
  count: number;
}

/**
 * Aggregate dense GPS presentations into fixed grid cells. Source rows remain
 * untouched and every returned cluster retains them for exact counts/labels.
 */
export function clusterByGrid<T>(
  rows: T[],
  pointOf: (row: T) => { lat: number; long: number },
  cellDegrees: number,
): GridCluster<T>[] {
  if (!Number.isFinite(cellDegrees) || cellDegrees <= 0) {
    throw new Error("Grid cell size must be greater than zero");
  }
  const cells = new Map<string, { lat: number; long: number; rows: T[] }>();
  for (const row of rows) {
    const point = pointOf(row);
    if (!Number.isFinite(point.lat) || !Number.isFinite(point.long)) continue;
    const latCell = Math.floor((point.lat + 90) / cellDegrees);
    const longCell = Math.floor((point.long + 180) / cellDegrees);
    const key = `${latCell}:${longCell}`;
    const cell = cells.get(key) ?? { lat: 0, long: 0, rows: [] };
    cell.lat += point.lat;
    cell.long += point.long;
    cell.rows.push(row);
    cells.set(key, cell);
  }
  return [...cells.entries()].map(([key, cell]) => ({
    key,
    lat: cell.lat / cell.rows.length,
    long: cell.long / cell.rows.length,
    rows: cell.rows,
    count: cell.rows.length,
  }));
}
