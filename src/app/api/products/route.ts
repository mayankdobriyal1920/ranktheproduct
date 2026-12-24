import { catalogue, parseQuery } from '@/lib/server/catalogue'

export async function GET(request: Request): Promise<Response> {
  const query = parseQuery(new URL(request.url).searchParams)
  if (!query)
    return Response.json(
      { error: 'Invalid catalogue parameters' },
      { status: 400 },
    )
  const rows = await catalogue(query)
  if (!rows)
    return Response.json({ error: 'Catalogue unavailable' }, { status: 503 })
  const histogram = Array.from({ length: 10 }, (_, i) => ({
    histogram_bucket: i + 1,
    histogram_count: rows.reduce((n, p) => n + (p.histogram[i] ?? 0), 0),
  }))
  const products = rows.map((p) => ({
    ...p,
    is_provisional: p.vote_count < 5,
    display_text: p.vote_count
      ? p.ordinary_mean?.toFixed(1) + (p.vote_count < 5 ? ' Provisional' : '')
      : 'No ratings yet',
  }))
  return Response.json(
    {
      products,
      histogram,
      total: rows[0]?.total ?? 0,
      total_eligible_votes: rows.reduce((n, p) => n + p.vote_count, 0),
      limit: query.limit,
      offset: query.offset,
    },
    { headers: { 'Cache-Control': 'private, no-store' } },
  )
}
