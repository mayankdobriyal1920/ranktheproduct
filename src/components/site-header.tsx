'use client'

/** Shared site header with a search entry point and accessible skip link. */

import Link from 'next/link'
import { usePathname } from 'next/navigation'

export function SiteHeader(): React.ReactElement | null {
  const pathname = usePathname()
  if (pathname === '/') return null

  return (
    <>
      <a
        href="#site-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-background focus:px-3 focus:py-2 focus:outline-2"
      >
        Skip to main content
      </a>
      <header className="site-header">
        <nav className="site-header__inner" aria-label="Main navigation">
          <Link href="/" className="site-brand">
            <img src="/official-logo.png" alt="" width="36" height="36" />
            Rank<span>The</span>Product
          </Link>
          <form action="/" role="search" className="site-search">
            <svg
              aria-hidden="true"
              width="19"
              height="19"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="10" cy="10" r="7" />
              <path d="m15 15 6 6" />
            </svg>
            <input
              type="search"
              name="q"
              maxLength={80}
              placeholder="Search products or brands"
              aria-label="Search products or brands"
            />
          </form>
          <div className="site-header__links">
            <Link href="/brand">For brands</Link>
            <Link className="site-header__cta" href="/login">
              Sign in
            </Link>
          </div>
        </nav>
      </header>
    </>
  )
}
