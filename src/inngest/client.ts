import { Inngest } from "inngest";
import { scoreMiddleware } from "inngest/experimental";

export const inngest = new Inngest({
    id: "iteration-industries",

    signingKey: process.env.FACTORY_INNGEST_SIGNING_KEY,
    eventKey: process.env.FACTORY_INNGEST_EVENT_KEY,

    middleware: [scoreMiddleware()],
    checkpointing: { maxRuntime: "40s" }
});