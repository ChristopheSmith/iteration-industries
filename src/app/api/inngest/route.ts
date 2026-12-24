import { serve } from "inngest/next";
import { inngest } from "../../../inngest/client";

import { startFactory } from "../../../inngest/functions/start";
import { departmentAgent } from "../../../inngest/functions/department";
import { collectReports } from "../../../inngest/functions/collect";
import { directorAgent } from "../../../inngest/functions/director";
import { migrateFactory } from "../../../inngest/functions/migration";

import {
    commissionFactory, commissioningDebounce, commissioningThrottle,
    commissioningQueue, commissioningSafety, commissioningSafetyOutcome
} from "../../../inngest/functions/commissioning";

export const maxDuration = 60;

export const { GET, POST, PUT } = serve({
    client: inngest,
    functions: [
        startFactory,
        departmentAgent,
        collectReports,
        directorAgent,
        migrateFactory,
        commissionFactory,
        commissioningDebounce,
        commissioningThrottle,
        commissioningQueue,
        commissioningSafety,
        commissioningSafetyOutcome
    ]
});