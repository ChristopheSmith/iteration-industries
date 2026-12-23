import { inngest } from "../client";
import { initializeFactory } from "../../factory";

export const startFactory = inngest.createFunction(
    {
        id: "start-factory",
        triggers: {
            event: "factory/start"
        },
        debounce: {
            key: "event.data.sessionId",
            period: "2s"
        }
    },

    async ({ event, step }) => {

        const state = await step.run(
            "initialize",
            () => initializeFactory()
        );

        const roles = ["CPU", "RAM", "BUS"];

        await step.sendEvent(
            "request-department-reports",
            roles.map(role => ({
                name: "factory/department.requested",
                data: {
                    sessionId: event.data.sessionId,
                    role,
                    state
                }
            }))
        );
    }
);