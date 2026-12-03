#!/bin/sh
# Copies the shared readers/logic next to the server functions (Supabase deploys only supabase/functions).
cd "$(dirname "$0")/.." && cp shared/readers.js shared/logic.js shared/inbox.js shared/import.js supabase/functions/_shared/ && echo "shared → supabase/functions/_shared"
