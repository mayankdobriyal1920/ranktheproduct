import * as React from 'react'

export interface StatusProps {
  status: 'pending' | 'approved' | 'rejected' | 'resubmit'
  className?: string
}

export function Status({ status, className }: StatusProps) {
  const variants: Record<'pending' | 'approved' | 'rejected' | 'resubmit', string> = {
    pending: 'bg-yellow-100 text-yellow-800 rounded',
    approved: 'bg-green-100 text-green-800 rounded',
    rejected: 'bg-red-100 text-red-800 rounded',
    resubmit: 'bg-yellow-100 text-yellow-800 rounded',
  }

  const baseClass = 'inline-block px-2 py-0.5 text-xs font-medium rounded'
  const customClass = variants[status] || 'bg-gray-100 text-gray-800'

  return (
    <span className={`${baseClass} ${customClass} ${className || ''}`}>
      {status}
    </span>
  )
}