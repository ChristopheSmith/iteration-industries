import { activityChannel } from "../factory-progress";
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

        await step.realtime.publish("dispatch-activity", activityChannel({ sessionId: event.data.sessionId }).activity, {
            id: "dispatch", stage: "dispatch",
            lines: [{ speaker: "CONTROL", text: "Factory initialized. Three departmental requests dispatched. Stand by for reports." }]
        });

        await step.sendEvent("request-commissioning", {
            id: `factory-commissioning-${event.data.sessionId}`,
            name: "factory/commissioning.requested",
            data: { sessionId: event.data.sessionId }
        });
    }
);