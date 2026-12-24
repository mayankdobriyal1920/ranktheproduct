"use client"

import { ReactNode } from 'react'

export interface BadgeProps {
  kind: 'brand' | 'product' | 'pending' | 'approved' | 'rejected'
  children: ReactNode
  className?: string
}

export function Badge({ kind, children, className }: BadgeProps) {
  const variants: Record<'brand' | 'product' | 'pending' | 'approved' | 'rejected', string> = {
    brand: 'bg-indigo-100 text-indigo-800',
    product: 'bg-green-100 text-green-800',
    pending: 'bg-yellow-100 text-yellow-800',
    approved: 'bg-green-100 text-green-800',
    rejected: 'bg-red-100 text-red-800',
  }

  const baseClass = 'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium'
  const customClass = variants[kind] || 'bg-gray-100 text-gray-800'

  return (
    <span className={`${baseClass} ${customClass} ${className || ''}`}>
      {children}
    </span>
  )
}