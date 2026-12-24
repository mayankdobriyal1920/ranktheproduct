import { redirect } from 'next/navigation'
import { createSupabaseServerClient, getAccountSession } from '@/lib/server/auth-helpers'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/supabase'

interface PendingSubmission {
  id: string
  kind: string
  applicant_id: string
  target_id: string
  status: string
  challenge_code: string | null
  challenge_expiry: string | null
  private_reason: string | null
  reviewer_id: string | null
  reviewed_at: string | null
  created_at: string
  validated_proposed_values: any
  applicant_name: string
  applicant_email: string | null
  target_type: 'brand' | 'product'
  target_name: string
}

async function getSubmissions(
  supabase: SupabaseClient<Database>,
  filterStatus: string | undefined
): Promise<PendingSubmission[]> {
  let query = supabase
    .from('submissions')
    .select(`
      *,
      profiles:applicant_id (
        id,
        role,
        full_name,
        email
      )
    `)
    .eq('kind', 'brand')
    .eq('status', 'pending')

  if (filterStatus) {
    query = query.eq('status', filterStatus as any)
  }

  const { data, error } = await query.order('created_at', { ascending: false })

  if (error) throw error

  return (data || []).map((sub: any) => ({
    id: sub.id,
    kind: sub.kind,
    applicant_id: sub.applicant_id,
    target_id: sub.target_id,
    status: sub.status,
    challenge_code: sub.challenge_code,
    challenge_expiry: sub.challenge_expiry,
    private_reason: sub.private_reason,
    reviewer_id: sub.reviewer_id,
    reviewed_at: sub.reviewed_at,
    created_at: sub.created_at,
    validated_proposed_values: sub.validated_proposed_values,
    applicant_name: sub.profiles?.full_name || 'Unknown',
    applicant_email: sub.profiles?.email || null,
    target_type:
      sub.target_id.startsWith('brand-') ||
      sub.validated_proposed_values?.market
        ? 'brand'
        : 'product',
    target_name: sub.target_id,
  }))
}

export default async function ClaimsQueuePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const searchParamsResolved = await searchParams
  const supabase = await createSupabaseServerClient()
  const session = await getAccountSession()

  if (!session.is_authenticated || session.account_type !== 'operator') {
    redirect('/login')
  }

  const filterStatus = (searchParamsResolved.filterStatus as string) || undefined

  const submissions = await getSubmissions(supabase, filterStatus)

  return (
    <div className="min-h-screen bg-gray-50">
      <h1 className="text-3xl font-bold mb-6">Claims Queue</h1>

      <div className="bg-white p-4 rounded-lg mb-6 shadow-sm">
        <form className="flex gap-2">
          <select
            name="filterStatus"
            defaultValue={filterStatus ?? ''}
            className="border border-gray-300 rounded px-3 py-2 flex-1"
          >
            <option value="">All Submissions</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
          <button
            type="submit"
            className="px-4 py-2 border border-gray-300 rounded bg-blue-50 text-blue-600 hover:bg-blue-100"
          >
            Filter
          </button>
        </form>
      </div>

      {submissions.length === 0 ? (
        <div className="bg-white p-6 rounded-lg shadow-sm mb-4">
          {filterStatus ? (
            <p className="text-gray-600">No submissions with status: {filterStatus}</p>
          ) : (
            <p className="text-gray-600">No pending submissions found.</p>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {submissions.map((sub) => (
            <div
              key={sub.id}
              className="bg-white p-4 rounded-lg shadow-sm border border-gray-200"
            >
              <div className="flex justify-between items-start mb-3">
                <div>
                  <h3 className="font-medium text-lg">
                    {sub.target_type === 'brand'
                      ? `Brand: ${sub.target_name}`
                      : 'Product Claim'}
                  </h3>
                  <p className="text-sm text-gray-500">
                    Applicant: {sub.applicant_name}
                    {sub.applicant_email && (
                      <span className="text-gray-400">({sub.applicant_email})</span>
                    )}
                  </p>
                </div>
                <span className="text-xs font-medium text-gray-400">
                  {new Date(sub.created_at).toLocaleDateString()}
                </span>
              </div>

              <p className="text-sm text-gray-600 mb-3">
                {sub.validated_proposed_values?.name || 'No name provided'}
              </p>

              {sub.challenge_code && (
                <div className="bg-gray-100 p-3 rounded mb-3">
                  <p className="text-xs text-gray-500 mb-1">Challenge Code</p>
                  <p className="font-mono text-blue-600 break-all">
                    {sub.challenge_code}
                  </p>
                  <p className="text-xs text-gray-400">
                    Expires:{' '}
                    {sub.challenge_expiry
                      ? new Date(sub.challenge_expiry).toLocaleDateString()
                      : 'N/A'}
                  </p>
                </div>
              )}

              {sub.status === 'pending' && (
                <div className="space-y-3">
                  <form className="space-y-2">
                    <button
                      type="submit"
                      className="w-full bg-green-500 text-white py-2 rounded hover:bg-green-600"
                    >
                      Approve & Grant Access
                    </button>
                    <button
                      type="submit"
                      className="w-full bg-red-500 text-white py-2 rounded hover:bg-red-600"
                    >
                      Reject
                    </button>
                  </form>
                </div>
              )}

              {sub.status !== 'pending' && (
                <div className="mt-3 p-3 bg-gray-50 rounded text-xs">
                  <p className="text-gray-500">
                    Reviewed by:{' '}
                    {sub.reviewer_id ? 'Operator ' + sub.reviewer_id : 'Unassigned'}
                    {sub.reviewed_at && (
                      <>
                        <br />
                        {new Date(sub.reviewed_at).toLocaleString()}
                      </>
                    )}
                  </p>
                  {sub.private_reason && (
                    <p className="text-gray-400 mt-1 small">
                      Reason: {sub.private_reason}
                    </p>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}