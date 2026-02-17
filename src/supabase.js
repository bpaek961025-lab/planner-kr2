import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = "https://mirhtuzyjpqdynmipixr.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1pcmh0dXp5anBxZHlubWlwaXhyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzEyMTg4NDIsImV4cCI6MjA4Njc5NDg0Mn0.lCJKhYDvt-pAX9X2lsHub3FQeo9FKXpck08v_3eprps";

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
