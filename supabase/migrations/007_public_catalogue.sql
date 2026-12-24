-- Additive repair for existing installations with the 001 public table contract.
-- Returns only published product data and anonymous aggregates, never voter IDs.
create or replace function public.catalogue_page(
  search_query text default '', category_filter text default '', offset_val int default 0,
  limit_val int default 20, sort_by text default 'weighted', item_id uuid default null
) returns table (
  product_id uuid, product_name text, brand_id uuid, brand_name text, market text,
  category text, image_path text, vote_count bigint, ordinary_mean numeric,
  weighted_score numeric, global_rank bigint, histogram int[], total bigint
) language sql stable security definer set search_path = '' as $$
  with eligible as (
    select v.product_id, v.score from public.votes v
    join public.profiles u on u.id = v.user_id
    where u.role = 'individual' and u.is_active and not u.is_suspended
      and not u.is_deletion_requested
      and not exists (select 1 from public.operators o where o.id = u.id)
  ), stats as (
    select p.id, p.name, p.variant, b.id as bid, b.name as brand, p.market, p.category,
           p.image_path, count(e.score) as n, round(avg(e.score),1) as mean,
           (coalesce(sum(e.score),0)+55)::numeric/(count(e.score)+10) as weight
    from public.products p join public.brands b on b.id = p.brand_id
    left join eligible e on e.product_id = p.id
    where p.status = 'approved' and b.status = 'approved'
    group by p.id,b.id
  ), ranked as (
    select s.*, case when s.n >= 5 then row_number() over (
      order by (s.n>=5) desc, s.weight desc, s.n desc, s.id
    ) end as position_num from stats s
  ), filtered as (
    select r.*, count(*) over () as matches from ranked r
    where (item_id is null or r.id = item_id)
      and (category_filter='' or lower(r.category)=lower(category_filter))
      and (search_query='' or strpos(lower(concat_ws(' ',r.name,r.variant,r.brand)),
                                  lower(left(trim(search_query),80)))>0)
  )
  select f.id, f.name, f.bid, f.brand, f.market, f.category,
    case when f.image_path like 'approved/%' then f.image_path end,
    f.n, f.mean, f.weight, f.position_num,
    array(select count(e.score)::int from generate_series(1,10) as bins(i)
          left join eligible e on e.product_id=f.id and e.score=bins.i
          group by bins.i order by bins.i), f.matches
  from filtered f
  order by case when sort_by='votes' then f.n end desc,
    f.position_num nulls last, f.n desc, f.name, f.id
  limit greatest(1,least(limit_val,20)) offset greatest(offset_val,0)
$$;
revoke all on function public.catalogue_page(text,text,int,int,text,uuid) from public;
grant execute on function public.catalogue_page(text,text,int,int,text,uuid) to anon,authenticated;

create or replace function public.catalogue_brand(target uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'name',b.name,'market',b.market,'verified',b.verified_at is not null,
    'unclaimed',b.owner_id is null,
    'products',coalesce((
      select jsonb_agg(jsonb_build_object(
        'product_id',r.product_id,'product_name',r.product_name,
        'vote_count',r.vote_count,'ordinary_mean',r.ordinary_mean,
        'global_rank',case when r.vote_count>=5 then r.global_rank end
      ) order by (r.vote_count>=5) desc,r.global_rank)
      from public._published_ranked_products() r where r.brand_id=b.id
    ),'[]'::jsonb)
  ) from public.brands b where b.id=target and b.status='approved'
$$;
revoke all on function public.catalogue_brand(uuid) from public;
grant execute on function public.catalogue_brand(uuid) to anon,authenticated;
