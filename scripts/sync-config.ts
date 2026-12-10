// Public Supabase settings for syncing read status and Saved items across devices.
// Uses the spirits-collection app's Supabase project (table spirits_brief_sync, see supabase/sync.sql).
// The publishable key is meant to be public: it can only call the two sync functions, with a sync code.
export const SYNC_CONFIG: { url: string; key: string } | null = {
  url: "https://irdranqkqxbicfiigwec.supabase.co",
  key: "sb_publishable_6OVRX-58Sa8qZ5cM4WisnQ_XVyZmSzq",
};
