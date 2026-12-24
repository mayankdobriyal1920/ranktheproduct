/** Shared public header with accessible skip link and account links. */

import Link from 'next/link'
import type { PersonalAccountType } from '@/lib/domain/rating-interaction'

interface SiteHeaderProps {
  accountType: PersonalAccountType
}

export function SiteHeader({ accountType }: SiteHeaderProps): React.ReactElement {
  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-background focus:px-3 focus:py-2 focus:outline-2"
      >
        Skip to main content
      </a>
      <header className="border-b border-border p-4">
        <nav className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2" aria-label="Main navigation">
          <Link href="/" className="text-lg font-semibold text-foreground">RankTheProduct</Link>
          <div className="flex items-center gap-4 text-sm text-muted">
            <Link href="/" className="hover:text-foreground">Browse rankings</Link>
            {accountType === 'guest' ? (
              <Link href="/login" className="hover:text-foreground">Sign in</Link>
            ) : (
              <Link href="/me" className="hover:text-foreground">My ratings</Link>
            )}
          </div>
        </nav>
      </header>
    </>
  )
}
