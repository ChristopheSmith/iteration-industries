import { inngest } from "../client";
import { mockDirectorAgent } from "../../agents/mock";

export const directorAgent = inngest.createFunction(
    {
        id: "director-agent",
        triggers: {
            event: "factory/plan.requested"
        }
    },

    async ({ event, step }) => {

        return step.run(
            "propose-plan",
            () => mockDirectorAgent(
                event.data.attempt
            )
        );
    }
);