'use client'

import { Suspense, useState, useEffect, useCallback } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { useForm, useController } from 'react-hook-form'

import { createSupabaseBrowserClient } from '@/lib/supabase/browser'
import { rpcSubmitProduct } from '@/lib/server/rpc-helpers'

interface ProductFormValues {
  name: string
  variant?: string
  category: string
  market: string
  image_path: string
  pack_size?: string
  gtin?: string
}

interface ProductItem {
  id: string
  name: string
  variant: string
  category: string
  market: string
  status: string
  pack_sizes: string[]
  vote_count: number
  image_path: string
  created_at: string
}

interface DraftItem {
  id: string
  name: string
  variant: string
  category: string
  market: string
  pack_size: string
  gtin: string
  image_path: string
  last_save_time: string
}

interface BrandProductsState {
  showProductForm: boolean
  mode: 'new' | 'correction' | 'pack'
  productForm: ProductFormValues
  formErrors: Record<string, string>
  products: ProductItem[]
  drafts: DraftItem[]
  selectedProduct: ProductItem | null
  reviewQueue: ProductItem[]
  showBrandMetrics: boolean
  brandIdForMetrics: string
}

function BrandProductsContent() {
  const searchParams = useSearchParams()
  const router = useRouter()

  // Get brand ID from params or search
  const brandId = searchParams.get('brandId') || ''

  const initialState: ProductFormValues = {
    name: '',
    variant: '',
    category: 'global',
    market: 'global',
    image_path: '',
    pack_size: '',
    gtin: '',
  }

  const [state, setState] = useState<BrandProductsState>(() => ({
    showProductForm: false,
    mode: 'new',
    productForm: { ...initialState },
    formErrors: {},
    products: [],
    drafts: [],
    selectedProduct: null,
    reviewQueue: [],
    showBrandMetrics: false,
    brandIdForMetrics: '',
  }))

  // Fetch products for this brand
  useEffect(() => {
    if (!brandId) return
    ;(async () => {
      try {
        const supabase = createSupabaseBrowserClient()

        // Fetch products for this brand
        const { data: productsData, error: prodError } = await supabase
          .from('products')
          .select(`
            id, name, variant, category, market, status,
            image_path, created_at
          `)
          .eq('brand_id', brandId)
          .order('created_at', { ascending: false })

        if (prodError) throw prodError

        // Fetch products with their pack sizes and vote counts
        const productsWithVotes = await Promise.all(
          (productsData || []).map(async (p: any) => {
            // Get pack sizes
            const { data: packs, error: packError } = await supabase
              .from('product_packs')
              .select('pack_size')
              .eq('product_id', p.id)

            if (packError) throw packError

            // Get vote count
            const { count: voteCount, error: voteError } = await supabase
              .from('votes')
              .select('*', { count: 'exact', head: true })
              .eq('product_id', p.id)

            if (voteError) throw voteError

            return {
              id: p.id,
              name: p.name,
              variant: p.variant,
              category: p.category,
              market: p.market,
              status: p.status,
              pack_sizes: packs ? packs.map((pk: any) => pk.pack_size) : [],
              vote_count: voteCount || 0,
              image_path: p.image_path,
              created_at: p.created_at,
            } as ProductItem
          })
        )

        setState((prev) => ({
          ...prev,
          products: productsWithVotes,
        }))

        // Fetch drafts
        const { data: brandDrafts, error: draftError } = await supabase
          .from('drafts')
          .select(`
            id, name, variant, category, market, pack_size, gtin, image_path, last_save_time
          `)
          .eq('brand_id', brandId)
          .eq('kind', 'product')

        if (draftError) throw draftError
        setState((prev) => ({
          ...prev,
          drafts: brandDrafts || [],
        }))

        // Fetch review queue (pending products)
        const { data: pendingProducts, error: pendingError } = await supabase
          .from('products')
          .select(`
            id, name, variant, category, market, status,
            image_path, created_at
          `)
          .eq('brand_id', brandId)
          .eq('status', 'pending')
          .order('created_at', { ascending: false })

        if (pendingError) throw pendingError

        const pendingWithVotes = await Promise.all(
          (pendingProducts || []).map(async (p: any) => {
            const { count: voteCount, error: voteError } = await supabase
              .from('votes')
              .select('*', { count: 'exact', head: true })
              .eq('product_id', p.id)

            if (voteError) throw voteError

            return {
              id: p.id,
              name: p.name,
              variant: p.variant,
              category: p.category,
              market: p.market,
              status: p.status,
              pack_sizes: [],
              vote_count: voteCount || 0,
              image_path: p.image_path,
              created_at: p.created_at,
            } as ProductItem
          })
        )

        setState((prev) => ({
          ...prev,
          reviewQueue: pendingWithVotes,
        }))
      } catch (error: any) {
        alert(error.message || 'Failed to load brand products')
      }
    })()
  }, [brandId])

  // Product form submit handler
  const onProductSubmit = useCallback(async (formValues: ProductFormValues) => {
    setState((prev) => ({ ...prev, formErrors: {}, showProductForm: false }))

    try {
      // Normalize form data for RPC call
      const rpcData = {
        name: formValues.name,
        variant: formValues.variant || undefined,
        category: formValues.category,
        market: formValues.market,
        image_path: formValues.image_path || undefined,
        pack_size: formValues.pack_size || undefined,
        gtin: formValues.gtin || undefined,
      }

      // Call the server action to submit product
      const result = await rpcSubmitProduct(
        rpcData,
        brandId,
        state.mode === 'correction' && state.selectedProduct
          ? { is_correction: true, revert_to_original_product_id: state.selectedProduct.id }
          : undefined
      )

      // Refresh products and drafts
      ;(async () => {
        const supabase = createSupabaseBrowserClient()

        // Refresh products
        const { data: refreshedProducts, error: rerr } = await supabase
          .from('products')
          .select(`
            id, name, variant, category, market, status,
            image_path, created_at
          `)
          .eq('brand_id', brandId)
          .order('created_at', { ascending: false })

        if (rerr) throw rerr

        const productsWithVotes = await Promise.all(
          (refreshedProducts || []).map(async (p: any) => {
            const { count: voteCount, error: voteError } = await supabase
              .from('votes')
              .select('*', { count: 'exact', head: true })
              .eq('product_id', p.id)

            if (voteError) throw voteError

            return {
              id: p.id,
              name: p.name,
              variant: p.variant,
              category: p.category,
              market: p.market,
              status: p.status,
              pack_sizes: [],
              vote_count: voteCount || 0,
              image_path: p.image_path,
              created_at: p.created_at,
            } as ProductItem
          })
        )

        setState((prev) => ({
          ...prev,
          products: productsWithVotes,
        }))

        // Refresh drafts
        const { data: refreshedDrafts, error: derr } = await supabase
          .from('drafts')
          .select(`*`)
          .eq('brand_id', brandId)
          .eq('kind', 'product')

        if (derr) throw derr
        setState((prev) => ({
          ...prev,
          drafts: refreshedDrafts || [],
        }))

        setState((prev) => ({
          ...prev,
          productForm: { ...initialState },
          formErrors: {},
          showProductForm: false,
          mode: 'new',
          selectedProduct: null,
        }))

        alert('Product submitted successfully!')
      })()
    } catch (error: any) {
      setState((prev) => ({ ...prev, formErrors: { general: error.message || 'Failed to submit product' } }))
      setState((prev) => ({ ...prev, showProductForm: true }))
    }
  }, [brandId, state.mode, state.selectedProduct])

  // Handle draft save (simplified - just track in state for now)
  const saveDraft = useCallback(async (formValues: ProductFormValues) => {
    try {
      const supabase = createSupabaseBrowserClient()

      const { error: draftError } = await supabase
        .from('drafts')
        .insert({
          owner_id: '',
          brand_id: brandId,
          kind: 'product',
          proposed_fields: {
            name: formValues.name,
            variant: formValues.variant || undefined,
            category: formValues.category,
            market: formValues.market,
            pack_size: formValues.pack_size,
            gtin: formValues.gtin,
            image_path: formValues.image_path,
          },
          private_file_reference: '',
          last_save_time: new Date().toISOString(),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })

      if (draftError) throw draftError

      // Refresh drafts
      const { data: refreshedDrafts, error: derr } = await supabase
        .from('drafts')
        .select(`*`)
        .eq('brand_id', brandId)
        .eq('kind', 'product')

      if (derr) throw derr

      setState((prev) => ({
        ...prev,
        drafts: refreshedDrafts || [],
      }))

      alert('Draft saved successfully!')
    } catch (error: any) {
      alert(error.message || 'Failed to save draft')
    }
  }, [brandId])

  // Handle product selection for correction or pack size
  const handleProductSelect = useCallback((product: ProductItem) => {
    setState((prev) => ({
      ...prev,
      selectedProduct: product,
      mode: 'correction',
      productForm: {
        name: product.name,
        variant: product.variant,
        category: product.category,
        market: product.market,
        image_path: product.image_path || '',
        pack_size: product.pack_sizes?.[0] || '',
        gtin: '',
      },
    }))
  }, [])

  // Add pack size to existing product
  const addPackSize = useCallback(async () => {
    if (!state.selectedProduct || !state.productForm.pack_size) return

    try {
      const rpcData = {
        name: state.selectedProduct.name,
        variant: state.selectedProduct.variant,
        category: state.selectedProduct.category,
        market: state.selectedProduct.market,
        image_path: state.selectedProduct.image_path,
        pack_size: state.productForm.pack_size,
        gtin: state.productForm.gtin || undefined,
      }

      const result = await rpcSubmitProduct(
        rpcData,
        brandId,
        { is_correction: true, revert_to_original_product_id: state.selectedProduct.id }
      )

      // Refresh
      ;(async () => {
        const supabase = createSupabaseBrowserClient()
        const { data: refreshedProducts, error: rerr } = await supabase
          .from('products')
          .select(`
            id, name, variant, category, market, status,
            image_path, created_at
          `)
          .eq('brand_id', brandId)
          .order('created_at', { ascending: false })

        if (rerr) throw rerr

        const productsWithVotes = await Promise.all(
          (refreshedProducts || []).map(async (p: any) => {
            const { count: voteCount, error: voteError } = await supabase
              .from('votes')
              .select('*', { count: 'exact', head: true })
              .eq('product_id', p.id)

            if (voteError) throw voteError

            return {
              id: p.id,
              name: p.name,
              variant: p.variant,
              category: p.category,
              market: p.market,
              status: p.status,
              pack_sizes: [],
              vote_count: voteCount || 0,
              image_path: p.image_path,
              created_at: p.created_at,
            } as ProductItem
          })
        )

        setState((prev) => ({
          ...prev,
          products: productsWithVotes,
        }))
        setState((prev) => ({ ...prev, selectedProduct: null }))
        alert('Pack size added successfully!')
      })()
    } catch (error: any) {
      alert(error.message || 'Failed to add pack size')
    }
  }, [brandId, state.selectedProduct, state.productForm.pack_size, state.productForm.gtin])

  // Fetch brand metrics
  const fetchBrandMetrics = useCallback(async (id: string) => {
    setState((prev) => ({ ...prev, brandIdForMetrics: id, showBrandMetrics: true }))

    try {
      const supabase = createSupabaseBrowserClient()
      const { data, error } = await supabase
        .rpc('get_brand_metrics', { p_brand_id: id } as any)

      if (error) throw error
    } catch (error: any) {
      alert(error.message || 'Failed to fetch brand metrics')
    }
  }, [])

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto p-6">
        {/* Brand header */}
        <div className="mb-6">
          {brandId ? (
            <h1 className="text-2xl font-bold mb-2">
              Brand Products · {state.productForm.name || 'My Brand'}
            </h1>
          ) : (
            <h1 className="text-2xl font-bold mb-2">Brand Products</h1>
          )}
          <p className="text-sm text-gray-600">
            Manage your products, drafts, and submissions
          </p>
        </div>

        {/* Product form */}
        {state.showProductForm && (
          <div className="bg-white p-6 rounded-lg shadow-md mb-6 max-w-2xl">
            <h2 className="text-xl font-bold mb-4">
              {state.mode === 'correction' && state.selectedProduct
                ? `Edit Product: ${state.selectedProduct.name}`
                : state.mode === 'pack'
                  ? `Add Pack Size: ${state.selectedProduct?.name}`
                  : 'Add New Product'
              }
            </h2>
            <form onSubmit={(e) => {
              e.preventDefault()
              onProductSubmit(state.productForm)
            }} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Product Name</label>
                <input
                  name="name"
                  defaultValue={state.productForm.name}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      productForm: {
                        ...prev.productForm,
                        name: e.target.value,
                      },
                    }))
                  }
                  value={state.productForm.name}
                  className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g., Cocoa Crunch"
                />
                {state.formErrors.name && <p className="text-sm text-red-600">{state.formErrors.name}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Variant / Flavour</label>
                <input
                  name="variant"
                  defaultValue={state.productForm.variant}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      productForm: {
                        ...prev.productForm,
                        variant: e.target.value,
                      },
                    }))
                  }
                  value={state.productForm.variant}
                  className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g., Dark Chocolate"
                />
                <p className="text-xs text-gray-500">Leave blank if no variant</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                <select
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      productForm: {
                        ...prev.productForm,
                        category: e.target.value,
                      },
                    }))
                  }
                  value={state.productForm.category}
                  className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="global">Global</option>
                  <option value="in">India</option>
                  <option value="snacks">Snacks</option>
                  <option value="chocolates">Chocolates</option>
                  <option value="biscuits">Biscuits</option>
                  <option value="noodles">Instant Noodles</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Market</label>
                <select
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      productForm: {
                        ...prev.productForm,
                        market: e.target.value,
                      },
                    }))
                  }
                  value={state.productForm.market}
                  className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="global">Global</option>
                  <option value="in">India</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Image (optional)</label>
                <input
                  name="image_path"
                  defaultValue={state.productForm.image_path}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      productForm: {
                        ...prev.productForm,
                        image_path: e.target.value,
                      },
                    }))
                  }
                  value={state.productForm.image_path}
                  className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Image path or URL"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Pack Size</label>
                <input
                  name="pack_size"
                  defaultValue={state.productForm.pack_size}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      productForm: {
                        ...prev.productForm,
                        pack_size: e.target.value || undefined,
                      },
                    }))
                  }
                  value={state.productForm.pack_size}
                  className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g., 200g"
                />
                {state.mode !== 'pack' && (
                  <button
                    type="button"
                    onClick={() => setState((prev) => ({ ...prev, mode: 'pack' }))}
                    className="mt-2 px-2 py-1 bg-gray-100 text-sm text-gray-700 rounded hover:bg-gray-200"
                  >
                    Add pack size later
                  </button>
                )}
              </div>

              {state.productForm.gtin && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">GTIN (optional)</label>
                  <input
                    name="gtin"
                    defaultValue={state.productForm.gtin}
                    onChange={(e) =>
                      setState((prev) => ({
                        ...prev,
                        productForm: {
                          ...prev.productForm,
                          gtin: e.target.value || undefined,
                        },
                      }))
                    }
                    value={state.productForm.gtin}
                    className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Optional GTIN"
                  />
                </div>
              )}

              <button
                type="submit"
                className="w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700 disabled:opacity-50"
              >
                {state.mode === 'correction' ? 'Submit Correction' : 'Submit Product'}
              </button>
            </form>
          </div>
        )}

        {/* Products grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-8">
          {/* Approved Products */}
          <div className="bg-white rounded-lg shadow-lg p-6">
            <h2 className="text-xl font-bold mb-4">Published Products</h2>
            {state.products.length === 0 ? (
              <p className="text-gray-600">No published products yet.</p>
            ) : (
              <div className="space-y-4">
                {state.products.map((product) => (
                  <div
                    key={product.id}
                    className={`product-card ${product.status === 'approved' ? '' : 'opacity-50'}`}
                  >
                    <h3 className="font-medium truncate">{product.name}</h3>
                    {product.variant && (
                      <p className="text-sm text-gray-500">{product.variant}</p>
                    )}
                    <p className="text-sm text-gray-500">{product.category} · {product.market}</p>
                    <p className="text-sm font-medium">
                      {product.vote_count} votes
                    </p>
                    <span
                      className={`status-badge ${product.status}`}
                    >
                      {product.status}
                    </span>
                    <button
                      onClick={() => handleProductSelect(product)}
                      className="text-xs text-blue-600 hover:underline mt-2 block"
                    >
                      Edit
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Drafts */}
          <div className="bg-white rounded-lg shadow-lg p-6">
            <h2 className="text-xl font-bold mb-4">Private Drafts</h2>
            {state.drafts.length === 0 ? (
              <p className="text-gray-600">No drafts yet.</p>
            ) : (
              <div className="space-y-4">
                {state.drafts.map((draft) => (
                  <div key={draft.id} className="product-card">
                    <h3 className="font-medium truncate">{draft.name}</h3>
                    {draft.variant && (
                      <p className="text-sm text-gray-500">{draft.variant}</p>
                    )}
                    <p className="text-sm text-gray-500">{draft.category} · {draft.market}</p>
                    <p className="text-xs text-gray-500">Saved: {new Date(draft.last_save_time).toLocaleDateString()}</p>
                    <button
                      onClick={() => {
                        setState((prev) => ({
                          ...prev,
                          productForm: {
                            name: draft.name,
                            variant: draft.variant,
                            category: draft.category,
                            market: draft.market,
                            pack_size: draft.pack_size,
                            gtin: draft.gtin,
                            image_path: draft.image_path,
                          },
                          mode: 'new',
                          showProductForm: true,
                        }))
                      }}
                      className="text-xs text-blue-600 hover:underline mt-2 block"
                    >
                      Use Draft
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Review Queue */}
          <div className="bg-white rounded-lg shadow-lg p-6">
            <h2 className="text-xl font-bold mb-4">Review Queue</h2>
            {state.reviewQueue.length === 0 ? (
              <p className="text-gray-600">No pending submissions.</p>
            ) : (
              <div className="space-y-3">
                {state.reviewQueue.map((product) => (
                  <div
                    key={product.id}
                    className={`product-card ${product.status === 'pending' ? 'bg-yellow-50' : ''}`}
                  >
                    <h3 className="font-medium truncate">{product.name}</h3>
                    <p className="text-xs text-yellow-600">Pending review</p>
                    <p className="text-sm text-gray-500">{product.category} · {product.market}</p>
                    <button
                      onClick={() => handleProductSelect(product)}
                      className="text-xs text-red-600 hover:underline mt-1 block"
                    >
                      Review
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Brand metrics sidebar */}
        {state.showBrandMetrics && state.brandIdForMetrics && (
          <div className="bg-white rounded-lg shadow-lg p-6 mt-8 max-w-2xl mx-auto">
            <h2 className="text-xl font-bold mb-4">Brand Metrics</h2>
            <p className="text-sm text-gray-600 mb-4">
              7/30/90-day aggregate trends for brand {state.brandIdForMetrics}
            </p>
            <p className="text-gray-500 italic">Metrics loaded via RPC</p>
            <button
              onClick={() => setState((prev) => ({ ...prev, showBrandMetrics: false }))}
              className="mt-4 bg-gray-200 text-gray-700 px-4 py-2 rounded hover:bg-gray-300"
            >
              Close
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export default function BrandProducts(): React.ReactElement {
  return <Suspense fallback={null}><BrandProductsContent /></Suspense>
}