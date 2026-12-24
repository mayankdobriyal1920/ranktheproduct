import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import http from 'node:http'
import assert from 'node:assert/strict'
const db = new PGlite()
const sql = (n) => {
  const full = fs.readFileSync('supabase/migrations/' + n, 'utf8')
  // Goose migration files bundle Up and Down sections separated by a marker.
  // Only the Up section should be applied when building the fixture database;
  // applying the Down section would drop everything the Up section just created.
  const up = full.split(/\n-- \+goose Down/)[0]
  return up
}
try {
  await db.exec(
    'create schema auth;create table auth.users(id uuid primary key);create role authenticated;create role anon;create function auth.uid() returns uuid language sql as $$select null::uuid$$;',
  )
  for (const name of fs
    .readdirSync('supabase/migrations')
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    await db.exec(sql(name))
    process.stdout.write(name + ' passed\n')
  }
  await db.exec(`insert into public.brands(name,normalized_name,market,status) values ('Test Kitchen','test kitchen','IN','approved');
insert into public.products(name,category,brand_id,market) select (array['Masala Crisps','Dark Chocolate','Spiced Noodles','Mango Juice','Oat Biscuits'])[1+(i-1)%5]||' '||i,(array['Snacks','Chocolates','Noodles','Drinks','Biscuits'])[1+(i-1)%5],b.id,'India' from public.brands b,generate_series(1,41)i;
insert into auth.users select gen_random_uuid() from generate_series(1,10);
insert into public.profiles(id) select id from auth.users;
insert into public.votes(user_id,product_id,score) select u.id,p.id,10-((substring(p.name from '[0-9]+$')::int - 1)/9) from auth.users u cross join public.products p;
set role anon;`)
  const page = async (p = {}) =>
    (
      await db.query('select * from public.catalogue_page($1,$2,$3,$4,$5,$6)', [
        p.search_query || '',
        p.category_filter || '',
        p.offset_val || 0,
        p.limit_val || 20,
        p.sort_by || 'weighted',
        p.item_id || null,
      ])
    ).rows
  const rows = await page()
  assert.equal(rows.length, 20)
  assert.equal((await page({ offset_val: 40 })).length, 1)
  assert.equal((await page({ category_filter: 'snacks' })).length, 9)
  assert.equal((await page({ search_query: '%' })).length, 0)
  assert.equal((await page({ search_query: '_' })).length, 0)
  assert.equal((await page({ item_id: rows[9].product_id }))[0].global_rank, 10)
  assert.equal(rows[0].histogram[9], 10)
  assert.equal(
    (await db.query('select public.catalogue_brand($1) b', [rows[0].brand_id]))
      .rows[0].b.products.length,
    41,
  )
  assert.equal(
    (
      await db.query('select public.get_product_rating_details($1) p', [
        rows[0].product_id,
      ])
    ).rows[0].p.vote_count,
    10,
  )
  assert.equal((await page({ item_id: rows[0].product_id }))[0].total, 1)
  assert.equal(
    (await page({ category_filter: 'snacks' }))[0].global_rank,
    rows.find((r) => r.category === 'Snacks')?.global_rank ??
      (await page({ offset_val: 20 })).find((r) => r.category === 'Snacks')
        ?.global_rank,
  )
  assert.equal((await page({ search_query: '   TEST kitchen   ' })).length, 20)
  assert.equal(
    new Set(
      [
        ...rows,
        ...(await page({ offset_val: 20 })),
        ...(await page({ offset_val: 40 })),
      ].map((p) => p.product_id),
    ).size,
    41,
  )
  process.stdout.write('Catalogue SQL passed\n')
  if (!process.argv.includes('--serve')) {
    await db.close()
    process.exit(0)
  }
  http
    .createServer(async (req, res) => {
      let data = ''
      for await (const c of req) data += c
      res.setHeader('Content-Type', 'application/json')
      const p = JSON.parse(data || '{}')
      if (p.search_query === 'simulate-failure') {
        res.writeHead(503)
        return res.end('{"code":"fixture_failure"}')
      }
      if (req.url.endsWith('/catalogue_page')) {
        const rows = await page(p)
        return res.end(
          JSON.stringify(
            rows.map((r) => ({
              ...r,
              ordinary_mean: Number(r.ordinary_mean),
              weighted_score: Number(r.weighted_score),
            })),
          ),
        )
      }
      if (req.url.endsWith('/catalogue_brand')) {
        const { rows } = await db.query(
          'select public.catalogue_brand($1) result',
          [p.target],
        )
        return res.end(JSON.stringify(rows[0].result))
      }
      if (req.url.endsWith('/get_product_rating_details')) {
        const { rows } = await db.query(
          'select public.get_product_rating_details($1) result',
          [p.p_product],
        )
        return res.end(JSON.stringify(rows[0].result))
      }
      res.end('[]')
    })
    .listen(54678, '127.0.0.1')
} catch (e) {
  throw new Error(e.message, { cause: e })
}
