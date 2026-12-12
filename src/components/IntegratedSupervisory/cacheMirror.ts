/** Stop before stringifying a large dataset that belongs in IndexedDB, not localStorage. */
export function smallCacheMirror(cache: Record<string, unknown>, limit = 1_500_000): string | null {
  const { results, ...metadata } = cache;
  if (!Array.isArray(results)) { const text = JSON.stringify(cache); return text.length < limit ? text : null; }
  const meta = JSON.stringify(metadata);
  let size = meta.length + 12;
  const parts: string[] = [];
  for (const row of results) {
    const text = JSON.stringify(row) ?? "null";
    size += text.length + 1;
    if (size >= limit) return null;
    parts.push(text);
  }
  return meta.slice(0,-1) + (meta === '{}' ? '' : ',') + '"results":[' + parts.join(',') + ']}';
}
