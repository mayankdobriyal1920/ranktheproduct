// Test setup file for Vitest
// Global setup for test environment

import '@testing-library/jest-dom'

// Mock next/navigation
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/',
}))

// Mock next/image
vi.mock('next/image', () => {
  const actual = require('next/image')
  return (props: any) => {
    const { src, alt, ...rest } = props
    return actual({ ...rest, src, alt })
  }
})

// Mock Supabase browser client
vi.mock('@supabase/ssr', () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          single: () => Promise.resolve({ data: null, error: null }),
          maybeSingle: () => Promise.resolve({ data: null, error: null }),
        }),
        order: () => ({
          single: () => Promise.resolve({ data: null, error: null }),
        }),
      }),
    }),
    auth: {
      getUser: () => Promise.resolve({ data: { user: null }, error: null }),
      onAuthStateChange: () => [['SIGNED_OUT', null]],
    },
    rpc: () => Promise.resolve({ data: null, error: null }),
    storage: {
      from: () => ({
        upload: () => Promise.resolve({ data: {}, error: null }),
        getPublicUrl: () => ({ data: { publicUrl: '' } }),
      }),
    },
  }),
}))

// Mock react-dom
vi.mock('react-dom', async () => {
  const actual = await import('react-dom')
  return {
    ...actual,
    render: async (...args: unknown[]) => {
      const result = await actual.render(...args)
      return result
    },
  }
})

// Mock @supabase/storage
vi.mock('@supabase/storage', () => ({
  createClient: () => ({
    from: () => ({
      upload: () => Promise.resolve({ data: {}, error: null }),
      getPublicUrl: () => ({ data: { publicUrl: '' } }),
      remove: () => Promise.resolve({ data: {}, error: null }),
    }),
  }),
}))
