/**
 * Synthetic local Supabase-compatible stub for T12 browser E2E tests.
 * Runs only on localhost under Playwright; contains synthetic fixtures and
 * never connects to a real Supabase project or production data.
 */

import http from 'node:http'

const PORT = Number(process.env.T12_STUB_PORT || 54329)
const U1 = '11111111-1111-1111-1111-111111111111'
const U2 = '11111111-1111-1111-1111-111111111112'
const BRAND_USER = '22222222-2222-2222-2222-222222222222'
const BRAND_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
const P1 = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
const P2 = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbc'
const P3 = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbd'
const P4 = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbe'
const P5 = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbf'

const CATALOG = {
  [P1]: { product_id: P1, brand_id: BRAND_ID, product_name: 'Example Cocoa Crunch', brand_name: 'Example Foods', category: 'chocolates', market: 'global' },
  [P2]: { product_id: P2, brand_id: BRAND_ID, product_name: 'Hidden Biscuit', brand_name: 'Hidden Foods', category: 'biscuits', market: 'global', hidden: true },
  [P3]: { product_id: P3, brand_id: BRAND_ID, product_name: 'Pending Noodles', brand_name: 'Example Foods', category: 'noodles', market: 'global', hidden: true },
  [P4]: { product_id: P4, brand_id: BRAND_ID, product_name: 'Salted Crisps', brand_name: 'Example Foods', category: 'snacks', market: 'global' },
  [P5]: { product_id: P5, brand_id: BRAND_ID, product_name: 'Vanilla Waves', brand_name: 'Example Foods', category: 'biscuits', market: 'global' },
}

const USERS = {
  'token-individual-1': { id: U1, role: 'individual', email: 'individual1@example.test' },
  'token-individual-1-session-2': { id: U1, role: 'individual', email: 'individual1@example.test' },
  'token-individual-2': { id: U2, role: 'individual', email: 'individual2@example.test' },
  'token-brand': { id: BRAND_USER, role: 'brand', email: 'brand@example.test' },
}

let votes = new Map()
let favourites = new Map()
let voteEvents = []
let deletionRequested = new Set()
let config = { rateLimited: false, votingEnabled: true, delayMs: 0 }

function reset() {
  votes = new Map()
  favourites = new Map()
  voteEvents = []
  deletionRequested = new Set()
  config = { rateLimited: false, votingEnabled: true, delayMs: 0 }
}

function bearer(request) {
  const header = request.headers.authorization || ''
  const match = /^Bearer\s+(.+)$/i.exec(header)
  return match ? match[1] : null
}

function published() {
  return Object.values(CATALOG).filter((item) => !item.hidden)
}

function distributionFor(productId) {
  const counts = new Array(10).fill(0)
  for (const [key, vote] of votes.entries()) {
    if (key.endsWith(`:${productId}`)) counts[vote.score - 1] += 1
  }
  return counts.map((count, index) => ({ score: index + 1, count }))
}

function rankedProducts() {
  return published().map((item) => {
    const scores = []
    for (const [key, vote] of votes.entries()) {
      if (key.endsWith(`:${item.product_id}`)) scores.push(vote.score)
    }
    const count = scores.length
    const weighted = (scores.reduce((sum, score) => sum + score, 0) + 55) / (count + 10)
    const ordinary = count === 0 ? 0 : Math.round((scores.reduce((sum, score) => sum + score, 0) / count) * 10) / 10
    return {
      ...item,
      vote_count: count,
      weighted_score: weighted,
      ordinary_mean: ordinary,
      is_provisional: count < 5,
      display_text: count === 0 ? 'No ratings yet' : count < 5 ? `${ordinary.toFixed(1)} Provisional` : ordinary.toFixed(1),
    }
  }).sort((a, b) => b.weighted_score - a.weighted_score || b.vote_count - a.vote_count || a.product_id.localeCompare(b.product_id))
    .map((item, index) => ({ ...item, global_rank: index + 1 }))
}

function details(productId, user) {
  const product = rankedProducts().find((item) => item.product_id === productId)
  if (!product) {
    return { ok: false, code: 'UNAVAILABLE', message: 'This product is not available.', request_id: 'stub-unavailable' }
  }
  const key = user ? `${user.id}:${productId}` : ''
  const myVote = user && votes.has(key) ? votes.get(key).score : null
  const isFavourite = user ? favourites.has(key) : false
  return {
    ok: true,
    code: 'OK',
    ...product,
    distribution: distributionFor(productId),
    my_vote: myVote,
    is_favourite: isFavourite,
    voting_enabled: config.votingEnabled,
    request_id: `stub-${Date.now()}`,
  }
}

function refresh(productId, user, status, message) {
  const product = details(productId, user)
  const oneMinuteAgo = Date.now() - 60_000
  const oneDayAgo = Date.now() - 86_400_000
  const minute = voteEvents.filter((event) => event.userId === user.id && event.at > oneMinuteAgo)
  const day = voteEvents.filter((event) => event.userId === user.id && event.at > oneDayAgo)
  return {
    ok: true,
    code: 'OK',
    status,
    message,
    product_id: productId,
    brand_id: product.brand_id,
    product_name: product.product_name,
    brand_name: product.brand_name,
    category: product.category,
    market: product.market,
    my_vote: product.my_vote,
    vote_count: product.vote_count,
    weighted_score: product.weighted_score,
    ordinary_mean: product.ordinary_mean,
    is_provisional: product.is_provisional,
    display_text: product.display_text,
    global_rank: product.global_rank,
    distribution: product.distribution,
    minute_remaining: Math.max(0, 20 - minute.length),
    day_remaining: Math.max(0, 150 - day.length),
    request_id: `stub-${Date.now()}`,
  }
}

function errorResult(code, message, retryAfterSeconds = null) {
  return { ok: false, code, message, retry_after_seconds: retryAfterSeconds, request_id: `stub-${Date.now()}` }
}

function checkPersonal(user, context) {
  if (!user) return errorResult('LOGIN_REQUIRED', 'Please sign in with Google to continue.')
  if (user.role !== 'individual') return errorResult('FORBIDDEN', 'Only individual accounts have personal ratings and favourites.')
  if (deletionRequested.has(user.id)) return errorResult('FORBIDDEN', 'Your account has a pending deletion request and cannot change personal data.')
  if (config.rateLimited && (context === 'set_vote' || context === 'remove_vote')) {
    return errorResult('RATE_LIMITED', 'You have reached the limit of 20 rating changes per minute. Try again in 30 seconds.', 30)
  }
  return null
}

function handleRpc(name, body, user) {
  switch (name) {
    case 'get_account_session':
      return {
        is_authenticated: Boolean(user),
        account_type: user?.role ?? 'guest',
        is_active: Boolean(user),
        is_suspended: false,
        is_deletion_requested: user ? deletionRequested.has(user.id) : false,
        terms_version: 1,
        voting_enabled: config.votingEnabled,
      }
    case 'get_voting_switch':
      return { voting_enabled: config.votingEnabled }
    case 'get_product_rating_details':
      return details(body.p_product, user)
    case 'my_votes': {
      const denied = checkPersonal(user, 'my_votes')
      if (denied) return denied
      const list = Array.from(votes.entries())
        .filter(([key]) => key.startsWith(`${user.id}:`))
        .map(([key, vote]) => {
          const productId = key.split(':')[1]
          const product = CATALOG[productId]
          return {
            vote_id: `vote-${key}`,
            product_id: productId,
            product_name: product.product_name,
            brand_id: product.brand_id,
            brand_name: product.brand_name,
            category: product.category,
            market: product.market,
            score: vote.score,
            created_at: vote.created_at,
            updated_at: vote.updated_at,
            is_favourite: favourites.has(key),
          }
        })
        .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
      return { ok: true, code: 'OK', votes: list, count: list.length, request_id: 'stub-my-votes' }
    }
    case 'set_vote': {
      const denied = checkPersonal(user, 'set_vote')
      if (denied) return denied
      const { p_product: productId, p_score: score, p_tried: tried } = body
      if (!CATALOG[productId] || CATALOG[productId].hidden) return errorResult('UNAVAILABLE', 'This product is not available for ratings right now.')
      if (!Number.isInteger(score) || score < 1 || score > 10) return errorResult('INVALID_INPUT', 'Choose a whole-number score from 1 to 10.')
      if (tried !== true) return errorResult('INVALID_INPUT', 'Please confirm you have tried this product before rating it.')
      if (!config.votingEnabled) return errorResult('VOTING_DISABLED', 'Voting is temporarily paused. Please try again later.')
      const key = `${user.id}:${productId}`
      const oneMinuteAgo = Date.now() - 60_000
      const minuteCount = voteEvents.filter((event) => event.userId === user.id && event.at > oneMinuteAgo).length
      if (minuteCount >= 20) return errorResult('RATE_LIMITED', 'You have reached the limit of 20 rating changes per minute. Try again in 30 seconds.', 30)
      const previous = votes.get(key)
      if (previous && previous.score === score) return refresh(productId, user, 'unchanged', 'Your rating is already saved.')
      const stamp = new Date().toISOString()
      votes.set(key, { score, created_at: previous?.created_at ?? stamp, updated_at: stamp })
      voteEvents.push({ userId: user.id, at: Date.now() })
      return refresh(productId, user, previous ? 'updated' : 'created', previous ? 'Your rating has been updated.' : 'Your rating has been saved.')
    }
    case 'remove_vote': {
      const denied = checkPersonal(user, 'remove_vote')
      if (denied) return denied
      const productId = body.p_product
      if (!config.votingEnabled) return errorResult('VOTING_DISABLED', 'Voting is temporarily paused. Please try again later.')
      const key = `${user.id}:${productId}`
      if (!votes.has(key)) return refresh(productId, user, 'already_absent', 'You have no rating to remove for this product.')
      votes.delete(key)
      voteEvents.push({ userId: user.id, at: Date.now() })
      return refresh(productId, user, 'removed', 'Your rating has been removed.')
    }
    case 'set_favourite': {
      const denied = checkPersonal(user, 'set_favourite')
      if (denied) return denied
      const productId = body.p_product
      if (!CATALOG[productId] || CATALOG[productId].hidden) return errorResult('UNAVAILABLE', 'This product is not available right now.')
      const key = `${user.id}:${productId}`
      if (body.p_favourite === true) {
        if (favourites.has(key)) return { ok: true, code: 'OK', status: 'unchanged', message: 'Your favourites are already up to date.', product_id: productId, is_favourite: true, request_id: 'stub-fav' }
        favourites.set(key, { created_at: new Date().toISOString() })
        return { ok: true, code: 'OK', status: 'added', message: 'Saved to your favourites.', product_id: productId, is_favourite: true, request_id: 'stub-fav' }
      }
      if (!favourites.has(key)) return { ok: true, code: 'OK', status: 'unchanged', message: 'Your favourites are already up to date.', product_id: productId, is_favourite: false, request_id: 'stub-fav' }
      favourites.delete(key)
      return { ok: true, code: 'OK', status: 'removed', message: 'Removed from your favourites. Your rating is unchanged.', product_id: productId, is_favourite: false, request_id: 'stub-fav' }
    }
    case 'my_favourites': {
      const denied = checkPersonal(user, 'my_favourites')
      if (denied) return denied
      const list = Array.from(favourites.entries())
        .filter(([key]) => key.startsWith(`${user.id}:`))
        .map(([key, fav]) => {
          const productId = key.split(':')[1]
          const product = CATALOG[productId]
          const vote = votes.get(key)
          const ranked = rankedProducts().find((item) => item.product_id === productId)
          return {
            product_id: productId,
            product_name: product.product_name,
            brand_id: product.brand_id,
            brand_name: product.brand_name,
            category: product.category,
            market: product.market,
            score: vote?.score ?? null,
            created_at: fav.created_at,
            voted_at: vote?.updated_at ?? null,
            is_favourite: true,
            vote_count: ranked.vote_count,
            display_text: ranked.display_text,
            global_rank: ranked.global_rank,
          }
        })
      return { ok: true, code: 'OK', favourites: list, count: list.length, request_id: 'stub-favourites' }
    }
    case 'my_discovery': {
      const denied = checkPersonal(user, 'my_discovery')
      if (denied) return denied
      const list = rankedProducts().filter((item) => !votes.has(`${user.id}:${item.product_id}`))
      return { ok: true, code: 'OK', products: list, count: list.length, request_id: 'stub-discovery' }
    }
    case 'request_account_deletion': {
      if (!user) return errorResult('LOGIN_REQUIRED', 'Please sign in with Google to continue.')
      if (deletionRequested.has(user.id)) return { ok: true, code: 'OK', status: 'already_requested', message: 'Your deletion request is already pending.', request_id: 'stub-deletion' }
      deletionRequested.add(user.id)
      return { ok: true, code: 'OK', status: 'requested', message: 'Your deletion request has been received. New activity is paused.', request_id: 'stub-deletion' }
    }
    default:
      return errorResult('RETRYABLE', 'Unsupported stub RPC.')
  }
}

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload)
  response.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
  })
  response.end(body)
}

const server = http.createServer((request, response) => {
  if (request.method === 'OPTIONS') {
    response.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
    })
    response.end()
    return
  }

  const url = new URL(request.url || '/', `http://127.0.0.1:${PORT}`)

  if (url.pathname === '/health') {
    sendJson(response, 200, { ok: true })
    return
  }
  if (url.pathname === '/__test/reset' && request.method === 'POST') {
    reset()
    sendJson(response, 200, { ok: true })
    return
  }
  if (url.pathname === '/__test/config' && request.method === 'POST') {
    let body = ''
    request.on('data', (chunk) => { body += chunk })
    request.on('end', () => {
      config = { ...config, ...JSON.parse(body || '{}') }
      sendJson(response, 200, config)
    })
    return
  }

  const token = bearer(request)
  const user = token ? (USERS[token] ?? null) : null

  if (url.pathname === '/auth/v1/user' && request.method === 'GET') {
    if (!user) {
      sendJson(response, 401, { message: 'Invalid JWT' })
      return
    }
    sendJson(response, 200, {
      id: user.id,
      aud: 'authenticated',
      role: 'authenticated',
      email: user.email,
      app_metadata: {},
      user_metadata: {},
    })
    return
  }

  const rpcMatch = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(url.pathname)
  if (rpcMatch && request.method === 'POST') {
    let body = ''
    request.on('data', (chunk) => { body += chunk })
    request.on('end', () => {
      let parsed = {}
      try { parsed = JSON.parse(body || '{}') } catch { parsed = {} }
      const result = handleRpc(rpcMatch[1], parsed, user)
      if (config.delayMs > 0) {
        setTimeout(() => sendJson(response, 200, result), config.delayMs)
      } else {
        sendJson(response, 200, result)
      }
    })
    return
  }

  sendJson(response, 404, { message: 'Not found' })
})

server.listen(PORT, '127.0.0.1', () => {
  process.stdout.write(`T12 synthetic Supabase stub listening on ${PORT}\n`)
})
