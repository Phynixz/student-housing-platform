export const supabasePublicConfig = {
  get url() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    if (!url) throw new Error("NEXT_PUBLIC_SUPABASE_URL is not configured.");
    return url;
  },
  get publishableKey() {
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
    if (!key) throw new Error("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is not configured.");
    return key;
  },
} as const;
