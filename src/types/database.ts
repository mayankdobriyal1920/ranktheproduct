/**
 * Shared domain types for RankTheProduct.
 *
 * These mirror the enum types defined in `supabase/migrations/001_initial_schema.sql`.
 */

export type UserRole = 'individual' | 'brand' | 'operator' | 'guest'
export type UserStatus = 'active' | 'inactive' | 'suspended'
export type ProductStatus = 'pending' | 'approved' | 'rejected' | 'archived'
export type PaymentStatus = 'pending' | 'completed' | 'refunded' | 'failed' | 'refund_pending'
export type BookingStatus = 'requested' | 'held' | 'confirmed' | 'rejected' | 'expired' | 'cancelled'
export type CampaignEventType = 'view' | 'click'
export type SupportKind = 'vote' | 'booking' | 'promotion' | 'general' | 'deletion'
export type ActionSubjectType =
  | 'vote'
  | 'favourite'
  | 'draft'
  | 'product'
  | 'brand'
  | 'booking'
  | 'payment'
  | 'refund'
export type RateEventType = 'vote' | 'update' | 'remove'
