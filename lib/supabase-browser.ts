import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import {
  isPublicPreview,
  unavailablePreviewClient,
} from '@/lib/public-preview';

export const supabaseBrowser = isPublicPreview
  ? unavailablePreviewClient<SupabaseClient<Database>>()
  : createClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        realtime: {
          params: {
            eventsPerSecond: 5,
          },
        },
      }
    );
