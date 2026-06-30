import { serve } from "inngest/next";

import { inngest } from "@/lib/inngest/client";
import {
  dataRetentionFn,
  evaluateSessionFn,
  gdprHardDeleteFn,
} from "@/lib/inngest/functions";

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [evaluateSessionFn, gdprHardDeleteFn, dataRetentionFn],
});
