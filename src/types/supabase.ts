/**
 * Database type definitions for RankTheProduct.
 *
 * Generated-style types matching `supabase/migrations/001_initial_schema.sql`.
 * Regenerate with `npm run db:types` when the local Supabase project is running.
 */

import type {
  ActionSubjectType,
  BookingStatus,
  CampaignEventType,
  PaymentStatus,
  ProductStatus,
  RateEventType,
  SupportKind,
  UserRole,
} from './database'

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

type Table<Row, Insert = Partial<Row>, Update = Partial<Row>, Relationships extends unknown[] = []> = {
  Row: Row
  Insert: Insert
  Update: Update
  Relationships: Relationships
}

type Relationship<ForeignTable extends string> = {
  foreignKeyName: string
  columns: string[]
  isOneToOne: boolean
  referencedRelation: ForeignTable
  referencedColumns: string[]
}

export interface Database {
  public: {
    Tables: {
      profiles: Table<{
        id: string
        role: UserRole
        is_active: boolean
        is_suspended: boolean
        is_deletion_requested: boolean
        terms_version: number
        terms_accepted_at: string | null
        created_at: string
        updated_at: string
      }>
      operators: Table<{
        id: string
        provisioned_at: string
      }>
      brands: Table<{
        id: string
        name: string
        normalized_name: string
        market: string
        logo_path: string | null
        owner_id: string | null
        verified_at: string | null
        status: ProductStatus
        created_at: string
        updated_at: string
      }>
      submissions: Table<{
        id: string
        kind: UserRole
        applicant_id: string
        target_id: string
        validated_proposed_values: Json
        challenge_code: string | null
        challenge_expiry: string | null
        status: ProductStatus
        private_reason: string | null
        reviewer_id: string | null
        reviewed_at: string | null
        created_at: string
        updated_at: string
      }>
      products: Table<
        {
          id: string
          brand_id: string
          name: string
          variant: string | null
          category: string
          market: string
          image_path: string | null
          status: ProductStatus
          created_at: string
          updated_at: string
        },
        Partial<{
          id: string
          brand_id: string
          name: string
          variant: string | null
          category: string
          market: string
          image_path: string | null
          status: ProductStatus
          created_at: string
          updated_at: string
        }>,
        Partial<{
          id: string
          brand_id: string
          name: string
          variant: string | null
          category: string
          market: string
          image_path: string | null
          status: ProductStatus
          created_at: string
          updated_at: string
        }>,
        [Relationship<'brands'>]
      >
      product_packs: Table<{
        id: string
        product_id: string
        pack_size: string
        gtin: string | null
        created_at: string
      }>
      drafts: Table<{
        id: string
        owner_id: string
        brand_id: string
        product_id: string | null
        kind: UserRole
        proposed_fields: Json
        private_file_reference: string | null
        last_save_time: string
        created_at: string
        updated_at: string
      }>
      favourites: Table<{
        id: string
        user_id: string
        product_id: string
        created_at: string
      }>
      media: Table<{
        id: string
        uploader_id: string
        submission_id: string | null
        draft_id: string | null
        private_path: string
        approved_path: string | null
        processing_state: string
        cleanup_deadline: string | null
        created_at: string
        updated_at: string
      }>
      votes: Table<{
        id: string
        user_id: string
        product_id: string
        score: number
        created_at: string
        updated_at: string
      }>
      bookings: Table<{
        id: string
        brand_id: string
        product_id: string
        start_time: string
        end_time: string
        price_paise: number
        currency: string
        status: BookingStatus
        hold_deadline: string
        paused: boolean
        payment_link: string | null
        unique_reference: string | null
        provider_id: string | null
        provider_verified_at: string | null
        created_at: string
        updated_at: string
      }>
      payments: Table<{
        id: string
        booking_id: string
        provider_payment_id: string
        amount_paise: number
        currency: string
        status: PaymentStatus
        capture_time: string | null
        completed_at: string | null
        fees_paise: number
        created_at: string
        updated_at: string
      }>
      refunds: Table<{
        id: string
        payment_id: string
        provider_refund_id: string
        amount_paise: number
        status: PaymentStatus
        initiated_at: string
        completed_at: string | null
        operator_id: string | null
        reason: string | null
        created_at: string
        updated_at: string
      }>
      campaign_counts: Table<
        {
          id: string
          booking_id: string
          utc_day: string
          views: number
          clicks: number
        },
        Partial<{
          id: string
          booking_id: string
          utc_day: string
          views: number
          clicks: number
        }>,
        Partial<{
          id: string
          booking_id: string
          utc_day: string
          views: number
          clicks: number
        }>,
        [Relationship<'bookings'>]
      >
      support_requests: Table<{
        id: string
        account_id: string
        kind: SupportKind
        item_id: string | null
        reason: string
        status: ProductStatus
        resolved_at: string | null
        operator_id: string | null
        created_at: string
        updated_at: string
      }>
      action_log: Table<{
        id: string
        actor_id: string
        action: ActionSubjectType
        object_id: string | null
        reason: string | null
        created_at: string
      }>
      rate_events: Table<{
        id: string
        user_id: string
        product_id: string
        event_type: RateEventType
        created_at: string
      }>
      settings: Table<{
        id: string
        sales_enabled: boolean
        display_enabled: boolean
        voting_enabled: boolean
        current_offer_price_paise: number
        updated_at: string
      }>
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: {
      user_role: UserRole
      product_status: ProductStatus
      payment_status: PaymentStatus
      booking_status: BookingStatus
      campaign_event_type: CampaignEventType
      support_kind: SupportKind
      action_subject_type: ActionSubjectType
      rate_event_type: RateEventType
    }
    CompositeTypes: Record<string, never>
  }
}
