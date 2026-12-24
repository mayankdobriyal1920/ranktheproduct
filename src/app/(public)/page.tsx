import Rankings from './rankings'
import { catalogue, parseQuery } from '@/lib/server/catalogue'
import { createSupabaseServerClient } from '@/lib/server/auth-helpers'

export const dynamic = 'force-dynamic'

async function signedIn(): Promise<boolean> {
  try {
    const client = await createSupabaseServerClient()
    return Boolean((await client.auth.getUser()).data.user)
  } catch {
    return false
  }
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}): Promise<React.ReactElement> {
  const params = new URLSearchParams()
  for (const [name, value] of Object.entries(await searchParams)) {
    if (typeof value === 'string' && ['q', 'category', 'sort'].includes(name))
      params.set(name, value)
  }
  const query = parseQuery(params) ?? parseQuery(new URLSearchParams())!
  const [rows, member] = await Promise.all([catalogue(query), signedIn()])
  return (
    <Rankings
      initial={rows}
      query={query}
      member={member}
      imageBase={process.env.R2_PUBLIC_BASE_URL || ''}
    />
  )
}
