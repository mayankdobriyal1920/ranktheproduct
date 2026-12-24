import { createSupabaseServerClient, requireOperator } from '@/lib/server/auth-helpers'
import Link from 'next/link'

interface QueueCounters {
  pending: number
  approved: number
  rejected: number
  resubmitted: number
}

export default async function OverviewPage() {
  const supabase = await createSupabaseServerClient()
  await requireOperator()

  const { count: pendingCount } = await supabase
    .from('submissions')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'pending')

  const { count: approvedCount } = await supabase
    .from('submissions')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'approved')

  const { count: rejectedCount } = await supabase
    .from('submissions')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'rejected')

  const { count: resubmittedCount } = (await supabase
    .from('submissions') as unknown as any)
    .select('*', { count: 'exact', head: true })
    .eq('decision_status', 'resubmit') as unknown as { count: number | null; error: Error | null }

  const counters: QueueCounters = {
    pending: pendingCount || 0,
    approved: approvedCount || 0,
    rejected: rejectedCount || 0,
    resubmitted: resubmittedCount || 0,
  }

  return (
    <div className="bg-white shadow-sm rounded-lg p-8 mb-8">
      <h2 className="text-2xl font-bold mb-6">Admin Overview</h2>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className="bg-blue-50 border-l-4 border-blue-500 p-4 rounded-b">
          <p className="text-3xl font-bold text-blue-600">{counters.pending}</p>
          <p className="text-sm text-gray-500">Pending Decisions</p>
        </div>
        <div className="bg-green-50 border-l-4 border-green-500 p-4 rounded-b">
          <p className="text-3xl font-bold text-green-600">{counters.approved}</p>
          <p className="text-sm text-gray-500">Approved</p>
        </div>
        <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-b">
          <p className="text-3xl font-bold text-red-600">{counters.rejected}</p>
          <p className="text-sm text-gray-500">Rejected</p>
        </div>
        <div className="bg-yellow-50 border-l-4 border-yellow-500 p-4 rounded-b">
          <p className="text-3xl font-bold text-yellow-600">{counters.resubmitted}</p>
          <p className="text-sm text-gray-500">Resubmitted</p>
        </div>
      </div>

      <nav className="mt-6 pt-6 border-t border-gray-200">
        <Link
          href='/admin/claims'
          className="text-blue-600 hover underline"
        >
          View Claims Queue ({counters.pending} pending)
        </Link>
        <span className="mx-2">|</span>
        <Link
          href='/admin/brands'
          className="text-blue-600 hover underline"
        >
          Brands Management
        </Link>
        <span className="mx-2">|</span>
        <Link
          href='/admin/products'
          className="text-blue-600 hover underline"
        >
          Products Management
        </Link>
      </nav>
    </div>
  )
}