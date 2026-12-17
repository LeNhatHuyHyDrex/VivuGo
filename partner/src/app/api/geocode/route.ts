// Geocoding runs on the server: some Vietnamese networks cannot resolve the providers at all.

async function lookup(q: string): Promise<[number, number] | null> {
  const headers = { 'User-Agent': 'VivuGo-Partner/1.0', 'Accept-Language': 'vi' };
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=vn&q=${encodeURIComponent(q)}`, { headers, signal: AbortSignal.timeout(8000) });
    const rows = res.ok ? ((await res.json()) as Array<{ lat: string; lon: string }>) : [];
    if (rows[0]) return [Number(rows[0].lat), Number(rows[0].lon)];
  } catch {
    // try the backup provider
  }
  const res = await fetch(`https://photon.komoot.io/api/?limit=1&bbox=102,8,110,24&q=${encodeURIComponent(q)}`, { headers, signal: AbortSignal.timeout(8000) });
  if (!res.ok) return null;
  const body = (await res.json()) as { features?: Array<{ geometry: { coordinates: [number, number] } }> };
  const point = body.features?.[0]?.geometry.coordinates;
  return point ? [point[1], point[0]] : null;
}

export async function GET(request: Request) {
  const q = (new URL(request.url).searchParams.get('q') ?? '').trim().slice(0, 200);
  if (q.length < 3) return Response.json({ point: null });
  // House numbers are often unmapped: retry with the street, then with the wider area.
  const noNumber = q.replace(/^\s*(số\s*)?[\dA-Za-z]*\d[\dA-Za-z/-]*\s+/i, '');
  const area = q.split(',').slice(1).join(',').trim();
  try {
    for (const [index, query] of [q, noNumber, area].entries()) {
      if (!query || (index === 1 && query === q)) continue;
      const point = await lookup(query);
      if (point) return Response.json({ point, approximate: index > 0 });
    }
    return Response.json({ point: null });
  } catch {
    return Response.json({ point: null }, { status: 502 });
  }
}
