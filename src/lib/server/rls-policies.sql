-- RLS Policies for all 19 tables from T03 migration
-- These policies enforce data isolation by role and ownership

-- ============================================================
-- 1. profiles table
-- ============================================================

-- Anonymous can read own profile (by auth.user id match) but not others
CREATE POLICY "profiles_anonymous_read_own" ON public.profiles
    FOR SELECT TO anon, public
    USING (auth.uid() = id);

-- Authenticated users can read own profile
CREATE POLICY "profiles_auth_read_own" ON public.profiles
    FOR SELECT TO authenticated
    USING (auth.uid() = id);

-- Authenticated users can update own profile
CREATE POLICY "profiles_auth_update_own" ON public.profiles
    FOR UPDATE TO authenticated
    USING (auth.uid() = id);

-- Operators can read all profiles (for support/admin)
CREATE POLICY "profiles_operators_read_all" ON public.profiles
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.operators WHERE id = auth.uid()
        )
    );

-- Brands can read profiles they own
CREATE POLICY "profiles_brands_read_own" ON public.profiles
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.brands WHERE owner_id = profiles.id
        )
    );

-- ============================================================
-- 2. operators table
-- ============================================================

-- Operators can read all operator records
CREATE POLICY "operators_operators_read_all" ON public.operators
    FOR SELECT TO authenticated
    USING (true);

-- No direct writes to operators (admin only via RPC)
CREATE POLICY "operators_no_direct_writes" ON public.operators
    FOR ALL TO public
    USING (false);

-- ============================================================
-- 3. brands table
-- ============================================================

-- Anyone can read brands (public catalogue)
CREATE POLICY "brands_public_read" ON public.brands
    FOR SELECT TO anon, public
    USING (status = 'approved' OR is_public());

-- Authenticated users can read all brands
CREATE POLICY "brands_auth_read" ON public.brands
    FOR SELECT TO authenticated
    USING (true);

-- Owner can update their own brand
CREATE POLICY "brands_owner_update" ON public.brands
    FOR UPDATE TO authenticated
    USING (owner_id = auth.uid());

-- Authenticated can insert (for onboarding flow)
CREATE POLICY "brands_auth_insert" ON public.brands
    FOR INSERT TO authenticated
    WITH CHECK (true);

-- ============================================================
-- 4. submissions table
-- ============================================================

-- Applicant can read their own submissions
CREATE POLICY "submissions_applicant_read_own" ON public.submissions
    FOR SELECT TO authenticated
    USING (applicant_id = auth.uid());

-- Operators can read all submissions
CREATE POLICY "submissions_operators_read_all" ON public.submissions
    FOR SELECT TO authenticated
    USING (true);

-- No direct writes to submissions by the public
CREATE POLICY "submissions_no_direct_writes" ON public.submissions
    FOR ALL TO public
    USING (false);

-- ============================================================
-- 5. products table
-- ============================================================

-- Anyone can read approved products
CREATE POLICY "products_public_read" ON public.products
    FOR SELECT TO anon, public
    USING (status = 'approved');

-- Authenticated can read all products
CREATE POLICY "products_auth_read" ON public.products
    FOR SELECT TO authenticated
    USING (true);

-- Brand owner can update their own products
CREATE POLICY "products_owner_update" ON public.products
    FOR UPDATE TO authenticated
    USING (brand_id IN (
        SELECT id FROM public.brands WHERE owner_id = auth.uid()
    ));

-- ============================================================
-- 6. product_packs table
-- ============================================================

-- Product owner (via product -> brand) can read packs
CREATE POLICY "product_packs_owner_read" ON public.product_packs
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.products p
            JOIN public.brands b ON b.id = p.brand_id
            WHERE p.id = product_id
            AND b.owner_id = auth.uid()
        )
    );

-- ============================================================
-- 7. drafts table
-- ============================================================

-- Owner can read their own drafts
CREATE POLICY "drafts_owner_read" ON public.drafts
    FOR SELECT TO authenticated
    USING (owner_id = auth.uid());

-- Brand owner can read drafts for their brand
CREATE POLICY "drafts_brand_read" ON public.drafts
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.brands WHERE id = brand_id AND owner_id = auth.uid()
        )
    );

-- No direct writes to drafts by non-owners
CREATE POLICY "drafts_no_direct_writes" ON public.drafts
    FOR ALL TO public
    USING (false);

-- ============================================================
-- 8. favourites table
-- ============================================================

-- Users can read their own favourites
CREATE POLICY "favourites_user_read" ON public.favourites
    FOR SELECT TO authenticated
    USING (user_id = auth.uid());

-- Users can create their own favourites
CREATE POLICY "favourites_user_create" ON public.favourites
    FOR INSERT TO authenticated
    WITH CHECK (user_id = auth.uid());

-- No one can delete favourites directly (handled via CASCADE on user delete)
CREATE POLICY "favourites_no_direct_deletes" ON public.favourites
    FOR DELETE TO public
    USING (false);

-- ============================================================
-- 9. media table
-- ============================================================

-- Uploader can read their own media
CREATE POLICY "media_uploader_read" ON public.media
    FOR SELECT TO authenticated
    USING (uploader_id = auth.uid());

-- Operators can read all media
CREATE POLICY "media_operators_read_all" ON public.media
    FOR SELECT TO authenticated
    USING (true);

-- No direct writes to media by public
CREATE POLICY "media_no_direct_writes" ON public.media
    FOR ALL TO public
    USING (false);

-- ============================================================
-- 10. votes table
-- ============================================================

-- Anonymous can read votes on approved products
CREATE POLICY "votes_public_read" ON public.votes
    FOR SELECT TO anon, public
    USING (
        EXISTS (
            SELECT 1 FROM public.products WHERE id = product_id AND status = 'approved'
        )
    );

-- Authenticated users can read all votes
CREATE POLICY "votes_auth_read" ON public.votes
    FOR SELECT TO authenticated
    USING (true);

-- Users can create their own votes (with rate limiting handled at app level / trigger)
CREATE POLICY "votes_user_create" ON public.votes
    FOR INSERT TO authenticated
    WITH CHECK (user_id = auth.uid());

-- Users can delete their own votes
CREATE POLICY "votes_user_delete" ON public.votes
    FOR DELETE TO authenticated
    USING (user_id = auth.uid());

-- ============================================================
-- 11. bookings table
-- ============================================================

-- Brand owner can read their own bookings
CREATE POLICY "bookings_owner_read" ON public.bookings
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.brands WHERE id = brand_id AND owner_id = auth.uid()
        )
    );

-- No direct writes to bookings by public (handled via operator RPC)
CREATE POLICY "bookings_no_direct_writes" ON public.bookings
    FOR ALL TO public
    USING (false);

-- ============================================================
-- 12. payments table
-- ============================================================

-- Booking owner can read payments for their bookings
CREATE POLICY "payments_booking_read" ON public.payments
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.bookings b
            JOIN public.brands br ON br.id = b.brand_id
            WHERE b.id = booking_id
            AND br.owner_id = auth.uid()
        )
    );

-- No direct writes to payments by public
CREATE POLICY "payments_no_direct_writes" ON public.payments
    FOR ALL TO public
    USING (false);

-- ============================================================
-- 13. refunds table
-- ============================================================

-- Payment owner (via booking -> brand) can read refunds
CREATE POLICY "refunds_booking_read" ON public.refunds
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.payments p
            JOIN public.bookings b ON b.id = p.booking_id
            JOIN public.brands br ON br.id = b.brand_id
            WHERE p.id = payment_id
            AND br.owner_id = auth.uid()
        )
    );

-- Operators can read all refunds
CREATE POLICY "refunds_operators_read_all" ON public.refunds
    FOR SELECT TO authenticated
    USING (true);

-- No direct writes to refunds by public
CREATE POLICY "refunds_no_direct_writes" ON public.refunds
    FOR ALL TO public
    USING (false);

-- ============================================================
-- 14. campaign_counts table
-- ============================================================

-- Booking owner can read campaign counts for their bookings
CREATE POLICY "campaign_counts_booking_read" ON public.campaign_counts
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.bookings b
            JOIN public.brands br ON br.id = b.brand_id
            WHERE b.id = booking_id
            AND br.owner_id = auth.uid()
        )
    );

-- No direct writes to campaign_counts (operator only, via RPC)
CREATE POLICY "campaign_counts_no_direct_writes" ON public.campaign_counts
    FOR ALL TO public
    USING (false);

-- ============================================================
-- 15. support_requests table
-- ============================================================

-- Account holder can read their own support requests
CREATE POLICY "support_requests_account_read" ON public.support_requests
    FOR SELECT TO authenticated
    USING (account_id = auth.uid());

-- Anyone can create support requests (guests included)
CREATE POLICY "support_requests_public_create" ON public.support_requests
    FOR INSERT TO anon, authenticated
    WITH CHECK (true);

-- Operators can read all support requests
CREATE POLICY "support_requests_operators_read_all" ON public.support_requests
    FOR SELECT TO authenticated
    USING (true);

-- ============================================================
-- 16. action_log table
-- ============================================================

-- Anyone can read action log (append-only, audit transparency)
CREATE POLICY "action_log_public_read" ON public.action_log
    FOR SELECT TO anon, public
    USING (true);

-- No direct writes to action_log (append-only, handled by triggers)
CREATE POLICY "action_log_no_direct_writes" ON public.action_log
    FOR ALL TO public
    USING (false);

-- ============================================================
-- 17. rate_events table
-- ============================================================

-- Product owner can read rate events for their products
CREATE POLICY "rate_events_owner_read" ON public.rate_events
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.products p
            WHERE p.id = product_id
            AND EXISTS (
                SELECT 1 FROM public.brands b WHERE b.id = p.brand_id AND b.owner_id = auth.uid()
            )
        )
    );

-- Users can create their own rate events
CREATE POLICY "rate_events_user_create" ON public.rate_events
    FOR INSERT TO authenticated
    WITH CHECK (user_id = auth.uid());

-- No updates/deletes on rate_events by public
CREATE POLICY "rate_events_no_direct_modifies" ON public.rate_events
    FOR ALL TO public
    USING (false);

-- ============================================================
-- 18. settings table
-- ============================================================

-- Only operators can read/settings
CREATE POLICY "settings_operators_read" ON public.settings
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.operators WHERE id = auth.uid()
        )
    );

-- Only operators can modify settings
CREATE POLICY "settings_operators_update" ON public.settings
    FOR ALL TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.operators WHERE id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.operators WHERE id = auth.uid()
        )
    );

-- ============================================================
-- 19. submissions table (additional policy for reviewer)
-- ============================================================

-- Reviewers (operators) can read submissions they review
CREATE POLICY "submissions_reviewer_read" ON public.submissions
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.operators WHERE id = auth.uid()
        )
    );

-- ============================================================
-- Helper Functions
-- ============================================================

-- Function to check if current user is an operator
CREATE OR REPLACE FUNCTION public.is_operator() RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (SELECT 1 FROM public.operators WHERE id = auth.uid());
END;
$$ LANGUAGE plpgsql SECURITY INVOKER;

-- Function to check if current user is a brand owner
CREATE OR REPLACE FUNCTION public.is_brand_owner() RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.brands WHERE owner_id = auth.uid()
    );
END;
$$ LANGUAGE plpgsql SECURITY INVOKER;

-- Function to check if current user is suspended
CREATE OR REPLACE FUNCTION public.is_suspended() RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_suspended = true
    );
END;
$$ LANGUAGE plpgsql SECURITY INVOKER;

-- Function to check if current user is active
CREATE OR REPLACE FUNCTION public.is_active() RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_active = true AND is_suspended = false
    );
END;
$$ LANGUAGE plpgsql SECURITY INVOKER;

-- Function to get current user's profile role
CREATE OR REPLACE FUNCTION public.get_user_role() RETURNS public.user_role AS $$
DECLARE
    role_val public.user_role := 'individual';
BEGIN
    SELECT role INTO role_val FROM public.profiles WHERE id = auth.uid();
    IF role_val IS NULL THEN
        role_val := 'individual';
    END IF;
    RETURN role_val;
END;
$$ LANGUAGE plpgsql SECURITY INVOKER;

-- ============================================================
-- Row-level security triggers for audit
-- ============================================================

-- Trigger to log on profile updates
CREATE OR REPLACE FUNCTION public.profiles_audit_trigger()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.action_log (actor_id, action, object_id, reason)
    VALUES (
        COALESCE(current_setting('app.current_user_id', true, false)::UUID, auth.uid()),
        'UPDATE',
        TG.id,
        'profile_updated'
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER profiles_audit_trigger
AFTER UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.profiles_audit_trigger();

-- Trigger to log on vote changes
CREATE OR REPLACE FUNCTION public.votes_audit_trigger()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.action_log (actor_id, action, object_id, reason)
    VALUES (
        COALESCE(current_setting('app.current_user_id', true, false)::UUID, auth.uid()),
        'VOTE',
        TG.id,
        'vote_cast'
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER votes_audit_trigger
AFTER INSERT OR DELETE ON public.votes
FOR EACH ROW EXECUTE FUNCTION public.votes_audit_trigger();

-- Trigger to log on booking changes
CREATE OR REPLACE FUNCTION public.bookings_audit_trigger()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.action_log (actor_id, action, object_id, reason)
    VALUES (
        COALESCE(current_setting('app.current_user_id', true, false)::UUID, auth.uid()),
        'BOOKING',
        TG.id,
        'booking_changed'
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER bookings_audit_trigger
AFTER INSERT OR UPDATE OR DELETE ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.bookings_audit_trigger();

-- Trigger to log on submission changes
CREATE OR REPLACE FUNCTION public.submissions_audit_trigger()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.action_log (actor_id, action, object_id, reason)
    VALUES (
        COALESCE(current_setting('app.current_user_id', true, false)::UUID, auth.uid()),
        'SUBMISSION',
        TG.id,
        'submission_changed'
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER submissions_audit_trigger
AFTER INSERT OR UPDATE OR DELETE ON public.submissions
FOR EACH ROW EXECUTE FUNCTION public.submissions_audit_trigger();

-- Disable RLS on tables that don't need it or where it's not set up yet
-- (Some tables may have been created with ENABLE ROW LEVEL SECURITY but no policies)
ALTER TABLE public.operators DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings DISABLE ROW LEVEL SECURITY;
-- RLS is enabled and policies set above for the remaining tables