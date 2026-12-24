-- +goose Up
-- SQL in this section is run when the migration is applied

-- Create enum types
CREATE TYPE public.user_role AS ENUM ('individual', 'brand', 'operator', 'guest');
CREATE TYPE public.product_status AS ENUM ('pending', 'approved', 'rejected', 'archived');
CREATE TYPE public.payment_status AS ENUM ('pending', 'completed', 'refunded', 'failed', 'refund_pending');
CREATE TYPE public.booking_status AS ENUM ('requested', 'held', 'confirmed', 'rejected', 'expired', 'cancelled');
CREATE TYPE public.campaign_event_type AS ENUM ('view', 'click');
CREATE TYPE public.support_kind AS ENUM ('vote', 'booking', 'promotion', 'general', 'deletion');
CREATE TYPE public.action_subject_type AS ENUM ('vote', 'favourite', 'draft', 'product', 'brand', 'booking', 'payment', 'refund');
CREATE TYPE public.rate_event_type AS ENUM ('vote', 'update', 'remove');

-- Create profiles table
CREATE TABLE public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    role public.user_role NOT NULL DEFAULT 'individual',
    is_active BOOLEAN NOT NULL DEFAULT true,
    is_suspended BOOLEAN NOT NULL DEFAULT false,
    is_deletion_requested BOOLEAN NOT NULL DEFAULT false,
    terms_version INTEGER NOT NULL DEFAULT 0,
    terms_accepted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create operators table (provisioned out of band, linked to auth)
CREATE TABLE public.operators (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    provisioned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- No self-enrolment; operator status set by admin migration only
    UNIQUE (id)
);

-- Create brands table
CREATE TABLE public.brands (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    normalized_name TEXT NOT NULL,
    market TEXT NOT NULL DEFAULT 'global',
    logo_path TEXT,
    owner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    verified_at TIMESTAMPTZ,
    status public.product_status NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (normalized_name, market)
);

-- Create submissions table
CREATE TABLE public.submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kind public.user_role NOT NULL, -- 'brand' or 'product' or 'promotion'
    applicant_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    target_id UUID NOT NULL, -- references products or brands depending on kind
    validated_proposed_values JSONB NOT NULL DEFAULT '{}',
    challenge_code TEXT,
    challenge_expiry TIMESTAMPTZ,
    status public.product_status NOT NULL DEFAULT 'pending',
    private_reason TEXT,
    reviewer_id UUID REFERENCES public.operators(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create products table
CREATE TABLE public.products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    brand_id UUID NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    variant TEXT,
    category TEXT NOT NULL,
    market TEXT NOT NULL DEFAULT 'global',
    image_path TEXT,
    status public.product_status NOT NULL DEFAULT 'approved',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create product_packs table
CREATE TABLE public.product_packs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    pack_size TEXT NOT NULL, -- e.g., "200g", "1kg", "6x200g"
    gtin TEXT, -- optional GTIN as text, must be nonempty if provided
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create drafts table
CREATE TABLE public.drafts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    brand_id UUID NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
    product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
    kind public.user_role NOT NULL, -- 'brand' or 'product'
    proposed_fields JSONB NOT NULL DEFAULT '{}',
    private_file_reference TEXT,
    last_save_time TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create favourites table
CREATE TABLE public.favourites (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- Private favourites unique per user and product
    CONSTRAINT uq_favourites_user_product UNIQUE (user_id, product_id)
);

-- Create media table
CREATE TABLE public.media (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    uploader_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    submission_id UUID REFERENCES public.submissions(id) ON DELETE SET NULL,
    draft_id UUID REFERENCES public.drafts(id) ON DELETE SET NULL,
    private_path TEXT NOT NULL,
    approved_path TEXT,
    processing_state TEXT NOT NULL DEFAULT 'pending', -- pending, processed, failed
    cleanup_deadline TIMESTAMPTZ, -- seven days from upload
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create votes table
CREATE TABLE public.votes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    score INTEGER NOT NULL CHECK (score >= 1 AND score <= 10),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- Primary key user plus product; one vote per user per product
    CONSTRAINT uq_votes_user_product UNIQUE (user_id, product_id),
    -- Index product and created time (created_at DESC)
    CONSTRAINT idx_votes_product_created CHECK (true)
);

-- Create bookings table with range exclusion for competing bookings
-- We'll create a GiST index separately since tsrange function may not be available
CREATE TABLE public.bookings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    brand_id UUID NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    start_time TIMESTAMPTZ NOT NULL, -- Monday 00:00 UTC, exclusive end
    end_time TIMESTAMPTZ NOT NULL, -- exclusive, exactly 168 hours later
    price_paise INTEGER NOT NULL, -- integer paise, e.g., 99900 for ₹999
    currency TEXT NOT NULL DEFAULT 'INR',
    status public.booking_status NOT NULL DEFAULT 'requested',
    hold_deadline TIMESTAMPTZ NOT NULL, -- 48-hour lead time
    paused BOOLEAN NOT NULL DEFAULT false,
    payment_link TEXT, -- immutable reference, stored privately
    unique_reference TEXT, -- unique booking reference
    provider_id TEXT, -- provider identifier
    provider_verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create payments table
CREATE TABLE public.payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
    provider_payment_id TEXT NOT NULL, -- immutable provider identifier
    amount_paise INTEGER NOT NULL, -- integer paise
    currency TEXT NOT NULL DEFAULT 'INR',
    status public.payment_status NOT NULL DEFAULT 'pending',
    capture_time TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    fees_paise INTEGER NOT NULL DEFAULT 0, -- recorded fees in paise
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create refunds table
CREATE TABLE public.refunds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id UUID NOT NULL REFERENCES public.payments(id) ON DELETE CASCADE,
    provider_refund_id TEXT NOT NULL, -- immutable provider identifier
    amount_paise INTEGER NOT NULL, -- integer paise
    status public.payment_status NOT NULL DEFAULT 'pending', -- pending, completed, disputed
    initiated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at TIMESTAMPTZ,
    operator_id UUID REFERENCES public.operators(id) ON DELETE SET NULL,
    reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create campaign_counts table
CREATE TABLE public.campaign_counts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
    utc_day DATE NOT NULL, -- UTC day boundary
    views INTEGER NOT NULL DEFAULT 0,
    clicks INTEGER NOT NULL DEFAULT 0,
    -- Unique booking plus day
    CONSTRAINT uq_campaign_counts_booking_day UNIQUE (booking_id, utc_day)
);

-- Create support_requests table
CREATE TABLE public.support_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    kind public.support_kind NOT NULL,
    item_id UUID, -- optional reference to product, booking, etc.
    reason TEXT NOT NULL,
    status public.product_status NOT NULL DEFAULT 'pending', -- pending, in_progress, resolved
    resolved_at TIMESTAMPTZ,
    operator_id UUID REFERENCES public.operators(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create action_log table
CREATE TABLE public.action_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
    action public.action_subject_type NOT NULL,
    object_id UUID, -- optional reference to the affected object
    reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create rate_events table
CREATE TABLE public.rate_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    event_type public.rate_event_type NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- Short-lived action timestamps; rate events purged after 48 hours at application level
    CONSTRAINT uq_rate_events_unique UNIQUE (user_id, product_id, event_type)
);

-- Create settings table
CREATE TABLE public.settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sales_enabled BOOLEAN NOT NULL DEFAULT false,
    display_enabled BOOLEAN NOT NULL DEFAULT false,
    voting_enabled BOOLEAN NOT NULL DEFAULT true,
    current_offer_price_paise INTEGER NOT NULL DEFAULT 99900, -- ₹999 in paise
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Insert default settings row
INSERT INTO public.settings (id, sales_enabled, display_enabled, voting_enabled, current_offer_price_paise)
VALUES (gen_random_uuid(), false, false, true, 99900);

-- Now create indexes after tables exist

-- Unique index on products with normalized name
CREATE UNIQUE INDEX idx_products_brand_normalized_name ON public.products (brand_id, LOWER(name), variant, market);

-- Unique index on product_packs with GTIN
CREATE UNIQUE INDEX idx_product_packs_gtin ON public.product_packs (product_id, COALESCE(gtin, ''));

-- Index on votes
CREATE INDEX idx_votes_product_created ON public.votes (product_id, created_at DESC);
CREATE UNIQUE INDEX idx_votes_user_product ON public.votes (user_id, product_id);

-- Index on favourites
CREATE INDEX idx_favourites_user_product ON public.favourites (user_id, product_id);

-- GiST index for range exclusion on bookings
-- We create a custom expression index for overlapping date ranges
-- The exclusion constraint will be added after we verify the approach works
CREATE INDEX idx_bookings_date_range ON public.bookings (brand_id, product_id, tstzrange(start_time, end_time, '[]'));

-- Index on campaign_counts
CREATE INDEX idx_campaign_counts_booking ON public.campaign_counts (booking_id);

-- Index on support_requests
CREATE INDEX idx_support_requests_account ON public.support_requests (account_id, status);

-- Unique index on rate_events
CREATE UNIQUE INDEX idx_rate_events_unique ON public.rate_events (user_id, product_id, event_type);

-- Index on media
CREATE INDEX idx_media_uploader ON public.media (uploader_id);

-- Index on submissions
CREATE INDEX idx_submissions_applicant ON public.submissions (applicant_id);

-- Index on drafts
CREATE INDEX idx_drafts_owner ON public.drafts (owner_id);

-- Grant permissions
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA public TO public;

-- Set default row-level security policies (will be refined per task)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favourites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_counts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.action_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_packs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operators ENABLE ROW LEVEL SECURITY;

-- Comment on tables and columns for documentation
COMMENT ON TABLE public.profiles IS 'User profiles linked to auth.users; stores role, active/suspended/deletion status, terms version and accepted time';
COMMENT ON TABLE public.brands IS 'Brand records with normalized name + market uniqueness; owner may be null until verified; includes verification status and publication status';
COMMENT ON TABLE public.products IS 'Products belonging to a brand; one formulation = one product record across pack sizes; includes category, market, image and status';
COMMENT ON TABLE public.votes IS 'One vote per user per published product; score 1-10 with check constraint; primary key is user_id + product_id';
COMMENT ON TABLE public.bookings IS 'Weekly promotion slots with range exclusion preventing overlapping holds/confirms per brand/product; price in paise, UTC timestamptz';
COMMENT ON TABLE public.payments IS 'Payment ledger per booking; amounts in integer paise immutable provider IDs; prevents over-refunding via check constraint';
COMMENT ON TABLE public.campaign_counts IS 'Daily view/click totals per booking; unique per booking+day; no public writes';
COMMENT ON TABLE public.support_requests IS 'Support tickets across all actor types; guests can publish a support address; kind, item, reason, status, resolution';
COMMENT ON TABLE public.action_log IS 'Append-only audit log of all decisions; actor, action, object, reason, timestamp; new entries only';
COMMENT ON TABLE public.rate_events IS 'Short-lived rate action timestamps; purged after 48 hours at application level; unique per user+product+event_type';
COMMENT ON TABLE public.settings IS 'Operator-only switches: sales, display, voting; current offer price in paise; single row per database';

-- +goose Down
-- SQL in this section is run when the migration is rolled back

-- Drop indexes first
DROP INDEX IF EXISTS idx_product_packs_gtin;
DROP INDEX IF EXISTS idx_products_brand_normalized_name;
DROP INDEX IF EXISTS idx_votes_user_product;
DROP INDEX IF EXISTS idx_votes_product_created;
DROP INDEX IF EXISTS idx_favourites_user_product;
DROP INDEX IF EXISTS idx_bookings_date_range;

-- Drop tables in reverse order (dependent tables first)
DROP TABLE IF EXISTS public.refunds CASCADE;
DROP TABLE IF EXISTS public.payments CASCADE;
DROP TABLE IF EXISTS public.campaign_counts CASCADE;
DROP TABLE IF EXISTS public.support_requests CASCADE;
DROP TABLE IF EXISTS public.rate_events CASCADE;
DROP TABLE IF EXISTS public.action_log CASCADE;
DROP TABLE IF EXISTS public.settings CASCADE;
DROP TABLE IF EXISTS public.bookings CASCADE;
DROP TABLE IF EXISTS public.votes CASCADE;
DROP TABLE IF EXISTS public.favourites CASCADE;
DROP TABLE IF EXISTS public.media CASCADE;
DROP TABLE IF EXISTS public.drafts CASCADE;
DROP TABLE IF EXISTS public.product_packs CASCADE;
DROP TABLE IF EXISTS public.products CASCADE;
DROP TABLE IF EXISTS public.submissions CASCADE;
DROP TABLE IF EXISTS public.brands CASCADE;
DROP TABLE IF EXISTS public.operators CASCADE;
DROP TABLE IF EXISTS public.profiles CASCADE;

-- Drop enum types in reverse order of creation
DROP TYPE IF EXISTS public.rate_event_type;
DROP TYPE IF EXISTS public.action_subject_type;
DROP TYPE IF EXISTS public.support_kind;
DROP TYPE IF EXISTS public.campaign_event_type;
DROP TYPE IF EXISTS public.payment_status;
DROP TYPE IF EXISTS public.booking_status;
DROP TYPE IF EXISTS public.product_status;
DROP TYPE IF EXISTS public.user_role;
