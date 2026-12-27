-- My Finance — Phase 10 Live Audit Fix
-- Drops the legacy unhardened 6-argument overload of apply_sync_operation created by migration 000002.
-- Only the hardened 7-argument apply_sync_operation (with DEFAULT FALSE on p_force_overwrite)
-- from migration 000004 should exist so PostgREST resolves cleanly and legacy bypass is impossible.

DROP FUNCTION IF EXISTS public.apply_sync_operation(UUID, TEXT, UUID, TEXT, INTEGER, JSONB);
