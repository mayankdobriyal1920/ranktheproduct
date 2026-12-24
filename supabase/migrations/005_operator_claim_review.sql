-- +goose Up
-- SQL in this section is run when the migration is applied

-- ============================================================
-- T14 · Operator Claim Review
-- Spec sections 3, 6: Operator overview, claim review and catalogue seeding
-- ============================================================

-- ------------------------------------------------------------
-- 1. Ensure submissions table has the necessary columns for
--    operator decision recording. These may already exist
--    from migration 001, but we add them here explicitly for
--    clarity and idempotency.
-- ------------------------------------------------------------

-- Add reviewer_id if not already present (references operator who made the decision)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'submissions' AND column_name = 'reviewer_id'
    ) THEN
        ALTER TABLE public.submissions ADD COLUMN reviewer_id UUID REFERENCES public.operators(id) ON DELETE SET NULL;
    END IF;
END$$;

-- Add reviewed_at if not already present
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'submissions' AND column_name = 'reviewed_at'
    ) THEN
        ALTER TABLE public.submissions ADD COLUMN reviewed_at TIMESTAMPTZ;
    END IF;
END$$;

-- Add private_reason if not already present (rejection/resubmission reason)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'submissions' AND column_name = 'private_reason'
    ) THEN
        ALTER TABLE public.submissions ADD COLUMN private_reason TEXT;
    END IF;
END$$;

-- Add decision_status if not already present (tracks the final decision)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'submissions' AND column_name = 'decision_status'
    ) THEN
        ALTER TABLE public.submissions ADD COLUMN decision_status public.product_status NOT NULL DEFAULT 'pending';
    END IF;
END$$;

-- ------------------------------------------------------------
-- 2. Create the seed_record RPC for operator-created brands and products.
--    This allows operators to seed factual records into the catalogue.
--    The record is created with 'approved' status and an optional
--    reviewer note.
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.seed_record(
    p_kind public.user_role NOT NULL, -- 'brand' or 'product'
    p_name TEXT NOT NULL,
    p_normalized_name TEXT NOT NULL,
    p_market TEXT NOT NULL DEFAULT 'global',
    p_target_id UUID, -- for products: references brand_id; for brands: optional
    p_extra_values JSONB DEFAULT '{}'::jsonb, -- additional fields (category, variant, etc.)
    p_proof_url TEXT, -- optional: public proof/verification URL
    p_logo_path TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    _operator_id UUID;
    _brand_id UUID;
    _product_id UUID;
    _submission_id UUID;
    _result JSONB;
BEGIN
    -- Verify the caller is an operator
    SELECT id INTO _operator_id FROM public.operators WHERE id = auth.uid();
    IF _operator_id IS NULL THEN
        RETURN public._vote_error(
            'FORBIDDEN',
            'Only operators can seed catalogue records.',
            NULL, NULL, NULL, 'seed_record_forbidden'
        );
    END IF;

    -- Handle brand seeding
    IF p_kind = 'brand'::public.user_role THEN
        -- Check for existing brand with same normalized name + market (conflict detection)
        IF EXISTS (
            SELECT 1 FROM public.brands
            WHERE normalized_name = p_normalized_name AND market = p_market
        ) THEN
            RETURN public._vote_error(
                'DUPLICATE',
                'A brand with this normalized name already exists in the selected market.',
                NULL, _operator_id, NULL, 'seed_brand_duplicate'
            );
        END IF;

        -- Insert the new brand with 'approved' status since operator is seeding it
        INSERT INTO public.brands (name, normalized_name, market, logo_path, owner_id, status, verified_at, created_at, updated_at)
        VALUES (
            p_name,
            p_normalized_name,
            p_market,
            p_logo_path,
            _operator_id, -- Operator becomes the owner
            'approved'::public.product_status,
            now(),
            now(),
            now()
        )
        RETURNING id INTO _brand_id;

        -- Create a submission record linking to the newly created brand
        -- This keeps the audit trail consistent with the claim review flow
        INSERT INTO public.submissions (kind, applicant_id, target_id, validated_proposed_values, challenge_code, challenge_expiry, status, reviewer_id, reviewed_at, private_reason, decision_status)
        VALUES (
            'brand'::public.user_role,
            _operator_id,
            _brand_id,
            p_extra_values,
            NULL, -- No challenge code needed for operator-seeded records
            NULL,
            'approved'::public.product_status,
            _operator_id,
            now(),
            NULL,
            'approved'
        )
        RETURNING id INTO _submission_id;

        _result := jsonb_build_object(
            'ok', true,
            'type', 'brand',
            'id', _brand_id,
            'submission_id', _submission_id,
            'message', 'Brand seeded successfully with operator approval.'
        );

    -- Handle product seeding
    ELSIF p_kind = 'product'::public.user_role THEN
        -- Validate that the target brand exists and is approved
        IF _target_id IS NULL THEN
            RETURN public._vote_error(
                'INVALID_INPUT',
                'A brand ID is required to seed a product.',
                NULL, _operator_id, NULL, 'seed_product_missing_brand'
            );
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM public.brands WHERE id = _target_id AND status = 'approved'
        ) THEN
            RETURN public._vote_error(
                'INVALID_INPUT',
                'The target brand must be approved before products can be seeded.',
                NULL, _operator_id, _target_id, 'seed_product_unapproved_brand'
            );
        END IF;

        -- Insert the new product with 'approved' status
        INSERT INTO public.products (brand_id, name, variant, category, market, image_path, status, created_at, updated_at)
        VALUES (
            _target_id,
            p_name,
            (p_extra_values->>'variant')::TEXT NULLIF '' NULL,
            (p_extra_values->>'category')::TEXT NULLIF '' NULL,
            p_market,
            NULL, -- No image path for seeded products by default
            'approved'::public.product_status,
            now(),
            now()
        )
        RETURNING id INTO _product_id;

        -- Create a submission record for the product
        INSERT INTO public.submissions (kind, applicant_id, target_id, validated_proposed_values, challenge_code, challenge_expiry, status, reviewer_id, reviewed_at, private_reason, decision_status)
        VALUES (
            'product'::public.user_role,
            _operator_id,
            _product_id,
            p_extra_values,
            NULL,
            NULL,
            'approved'::public.product_status,
            _operator_id,
            now(),
            NULL,
            'approved'
        )
        RETURNING id INTO _submission_id;

        _result := jsonb_build_object(
            'ok', true,
            'type', 'product',
            'id', _product_id,
            'submission_id', _submission_id,
            'message', 'Product seeded successfully with operator approval.'
        );
    ELSE
        RETURN public._vote_error(
            'INVALID_INPUT',
            'Invalid kind. Must be ''brand'' or ''product''.',
            NULL, _operator_id, NULL, 'seed_record_invalid_kind'
        );
    END IF;

    -- Log the action to the append-only audit log
    INSERT INTO public.action_log (actor_id, action, object_id, reason)
    VALUES (
        _operator_id,
        'seed',
        CASE WHEN p_kind = 'brand' THEN _brand_id ELSE _product_id END,
        'seed_record_' || p_kind
    );

    RETURN _result;
END
$$;

-- ------------------------------------------------------------
-- 3. Create the review_submission RPC for operator decisions.
--    This handles approve/reject/resubmit with evidence recording
--    and stale state guarding (revalidates within each transaction).
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.review_submission(
    p_submission_id UUID NOT NULL,
    p_decision public.product_status NOT NULL, -- 'approved' or 'rejected'
    p_reason TEXT, -- Free-form reason/evidence for the decision
    p_evidence_url TEXT DEFAULT NULL -- Optional URL to public proof/evidence
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    _submission public.submissions%ROWTYPE;
    _brand public.brands%ROWTYPE;
    _product public.products%ROWTYPE;
    _operator_id UUID;
    _current_status public.product_status;
    _conflict_check UUID;
    _audit_reason TEXT;
BEGIN
    -- Verify the caller is an operator
    SELECT id, kind, target_id, validated_proposed_values, status, applicant_id, decision_status, reviewer_id, reviewed_at INTO _submission
    FROM public.submissions
    WHERE id = p_submission_id;

    IF NOT FOUND THEN
        RETURN public._vote_error(
            'UNAVAILABLE',
            'Submission not found.',
            NULL, NULL, NULL, 'review_submission_not_found'
        );
    END IF;

    -- Stale state guarding: revalidate that the submission is still pending
    IF _submission.decision_status <> 'pending'::public.product_status THEN
        RETURN public._vote_error(
            'CONFLICT',
            'This submission has already been decided. A second decision cannot overwrite a completed review.',
            NULL, NULL, NULL, 'review_submission_stale_state'
        );
    END IF;

    -- Verify the caller is an operator
    SELECT id INTO _operator_id FROM public.operators WHERE id = auth.uid();
    IF _operator_id IS NULL THEN
        RETURN public._vote_error(
            'FORBIDDEN',
            'Only operators can review submissions.',
            NULL, NULL, NULL, 'review_submission_forbidden'
        );
    END IF;

    -- For approval: set brand/product to approved and attach operator as reviewer
    IF p_decision = 'approved'::public.product_status THEN
        -- Update submission with decision
        UPDATE public.submissions
        SET decision_status = p_decision,
            reviewer_id = _operator_id,
            reviewed_at = now(),
            private_reason = p_reason,
            status = 'approved'::public.product_status
        WHERE id = p_submission_id;

        -- If brand: approve the brand and set owner/verified
        IF _submission.kind = 'brand'::public.user_role THEN
            UPDATE public.brands
            SET owner_id = _operator_id,
                verified_at = now(),
                status = 'approved'::public.product_status,
                updated_at = now()
            WHERE id = _submission.target_id;

            -- Also approve any products under this brand that are pending
            UPDATE public.products
            SET status = 'approved'::public.product_status,
                updated_at = now()
            WHERE brand_id = _submission.target_id
              AND status <> 'approved';

            _audit_reason := 'submission_approved_brand';
        ELSIF _submission.kind = 'product'::public.user_role THEN
            -- Approve the product
            UPDATE public.products
            SET status = 'approved'::public.product_status,
                updated_at = now()
            WHERE id = _submission.target_id;

            _audit_reason := 'submission_approved_product';
        END IF;

    -- For rejection: allow resubmission without management access
    ELSIF p_decision = 'rejected'::public.product_status THEN
        -- Update submission with rejection
        UPDATE public.submissions
        SET decision_status = p_decision,
            reviewer_id = _operator_id,
            reviewed_at = now(),
            private_reason = p_reason,
            status = 'rejected'::public.product_status
        WHERE id = p_submission_id;

        _audit_reason := 'submission_rejected';

    -- Resubmit: allow the applicant to resubmit (status goes back to pending)
    ELSIF p_decision = 'resubmit'::public.product_status THEN
        -- Only the original applicant can resubmit, or an operator can force resubmit
        IF _submission.applicant_id <> auth.uid() AND NOT EXISTS (
            SELECT 1 FROM public.operators WHERE id = auth.uid()
        ) THEN
            RETURN public._vote_error(
                'FORBIDDEN',
                'Only the original applicant or an operator can initiate a resubmission.',
                NULL, _operator_id, NULL, 'review_submission_resubmit_forbidden'
            );
        END IF;

        -- Update submission status to pending for resubmission
        UPDATE public.submissions
        SET decision_status = 'pending'::public.product_status,
            reviewer_id = NULL,
            reviewed_at = NULL,
            private_reason = NULL,
            status = 'pending'::public.product_status
        WHERE id = p_submission_id;

        _audit_reason := 'submission_resubmitted';

    ELSE
        RETURN public._vote_error(
            'INVALID_INPUT',
            'Invalid decision. Must be ''approved'', ''rejected'', or ''resubmit''.',
            NULL, _operator_id, NULL, 'review_submission_invalid_decision'
        );
    END IF;

    -- Log the decision to the append-only audit log
    INSERT INTO public.action_log (actor_id, action, object_id, reason)
    VALUES (
        _operator_id,
        'review_' || p_decision,
        p_submission_id,
        _audit_reason || '_' || p_submission_id
    );

    -- Return current state
    SELECT status, decision_status, reviewer_id, reviewed_at, private_reason
    INTO _current_status, _current_decision_status, _current_reviewer_id, _current_reviewed_at, _current_private_reason
    FROM public.submissions WHERE id = p_submission_id;

    RETURN jsonb_build_object(
        'ok', true,
        'submission_id', p_submission_id,
        'decision', p_decision,
        'status', _current_status,
        'decision_status', _current_decision_status,
        'reviewer_id', _current_reviewer_id,
        'reviewed_at', _current_reviewed_at,
        'private_reason', _current_private_reason,
        'message', 'Decision recorded successfully.'
    );
END
$$;

-- Grant permissions
REVOKE ALL ON FUNCTION public.seed_record(UUID, TEXT, TEXT, TEXT, JSONB, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.review_submission(UUID, public.product_status, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.seed_record(UUID, TEXT, TEXT, TEXT, JSONB, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_submission(UUID, public.product_status, TEXT, TEXT) TO authenticated;

-- +goose Down
-- SQL in this section is run when the migration is rolled back

DROP FUNCTION IF EXISTS public.review_submission(UUID, public.product_status, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.seed_record(UUID, TEXT, TEXT, TEXT, JSONB, TEXT, TEXT);

-- Remove added columns from submissions (best effort, may need manual cleanup)
-- These are kept for historical reference; dropping them may break existing data.
-- DROP COLUMN IF EXISTS reviewer_id FROM public.submissions;
-- DROP COLUMN IF EXISTS reviewed_at FROM public.submissions;
-- DROP COLUMN IF EXISTS private_reason FROM public.submissions;
-- DROP COLUMN IF EXISTS decision_status FROM public.submissions;