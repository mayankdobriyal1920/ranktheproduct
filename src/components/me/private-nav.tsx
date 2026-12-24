'use client'

/** Private navigation shared by /me, /me/favourites, /me/discover and /account. */

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const LINKS = [
  { href: '/me', label: 'Rating history' },
  { href: '/me/favourites', label: 'Favourites' },
  { href: '/me/discover', label: 'Discover' },
  { href: '/account', label: 'Account' },
] as const

export function PrivateNav(): React.ReactElement {
  const pathname = usePathname()

  return (
    <nav aria-label="Personal dashboard" className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
      {LINKS.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          aria-current={pathname === link.href ? 'page' : undefined}
          className={[
            'rounded-md px-3 py-1.5 text-sm font-medium',
            pathname === link.href ? 'bg-primary text-primary-foreground' : 'text-muted hover:text-foreground',
          ].join(' ')}
        >
          {link.label}
        </Link>
      ))}
      <span className="ml-auto text-xs text-muted">Private to you</span>
    </nav>
  )
}
