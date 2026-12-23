import { serve } from "inngest/next";

import { inngest } from "../../../inngest/client";

import {
    testWorkflow
} from "../../../inngest/functions";

import {
    migrateFactory
} from "../../../inngest/migration";

export const { GET, POST, PUT } = serve({
    client: inngest,
    functions: [
        testWorkflow,
        migrateFactory
    ]
});