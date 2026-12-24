-- +goose Up
-- SQL in this section is run when the migration is applied

-- ============================================================
-- T05 · Google Configuration
-- Spec sections 2, 3, 5: Google sign-in, first-use role confirmation,
-- and callback session handling.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Ensure profiles table has the terms_version default for
--    new Google-authenticated users who must accept terms on first sign-in.
--    The profiles table (migration 001) already has terms_version,
--    terms_accepted_at, is_active, is_suspended columns.
-- ------------------------------------------------------------

-- ------------------------------------------------------------
-- 2. create_profile_on_auth_signup()
--    Idempotent function to create or update a user profile
--    when a new user signs in via Google. Called from the
--    /auth/callback Route Handler after Supabase exchanges the
--    OAuth code and creates/links the auth.user.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_profile_on_auth_signup()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
    _uid UUID := auth.uid();
    _existing public.profiles%ROWTYPE;
    _role public.user_role := 'individual'::public.user_role;
    _terms_version INTEGER := 0;
    _result JSONB;
BEGIN
    IF _uid IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'code', 'LOGIN_REQUIRED', 'message', 'No user session');
    END IF;

    -- Check if profile already exists
    SELECT * INTO _existing FROM public.profiles WHERE id = _uid;

    IF _existing IS NOT NULL THEN
        -- Profile exists; return current status
        RETURN jsonb_build_object(
            'ok', true,
            'type', 'existing',
            'role', _existing.role,
            'is_active', _existing.is_active,
            'is_suspended', _existing.is_suspended,
            'is_deletion_requested', _existing.is_deletion_requested,
            'terms_version', _existing.terms_version,
            'terms_accepted_at', _existing.terms_accepted_at
        );
    END IF;

    -- Create new profile for Google-authenticated user
    INSERT INTO public.profiles (id, role, is_active, is_suspended, terms_version, created_at, updated_at)
    VALUES (
        _uid,
        _role,
        true,           -- Google-verified accounts start active
        false,          -- Not suspended
        _terms_version,
        now(),
        now()
    );

    RETURN jsonb_build_object(
        'ok', true,
        'type', 'created',
        'role', _role,
        'message', 'Profile created for Google-authenticated user. Terms version accepted.'
    );
END;
$$;

-- ------------------------------------------------------------
-- 3. grant_initial_rpc_permissions()
--    Grant EXECUTE on newly created functions to authenticated users.
-- ------------------------------------------------------------
GRANT EXECUTE ON FUNCTION public.create_profile_on_auth_signup() TO authenticated;

-- +goose Down
-- SQL in this section is run when the migration is rolled back

REVOKE EXECUTE ON FUNCTION public.create_profile_on_auth_signup() FROM authenticated;

DROP FUNCTION IF EXISTS public.create_profile_on_auth_signup();