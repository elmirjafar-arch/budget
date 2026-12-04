#!/bin/sh
# Copies the shared readers/logic into the inbox function (Supabase deploys only what is inside supabase/functions/inbox).
cd "$(dirname "$0")/.." && cp shared/readers.js shared/logic.js shared/inbox.js supabase/functions/inbox/lib/ && echo "shared → supabase/functions/inbox/lib"
