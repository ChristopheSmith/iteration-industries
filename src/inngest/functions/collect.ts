import { NonRetriableError } from "inngest";
import { activityChannel, factoryChannel } from "../factory-progress";
import { inngest } from "../client";

export const collectReports = inngest.createFunction(
    {
        id: "collect-reports",

        triggers: {
            event: "factory/department.completed"
        },

        batchEvents: {
            maxSize: 3,
            timeout: "30s",
            key: "event.data.sessionId"
        }
    },

    async ({ events, step }) => {

        const reports = events.map(
            event => event.data.report
        );

        const complete = ["CPU", "RAM", "BUS"]
            .every(role =>
                reports.some(report => report.role === role)
            );

        const failure = reports.length !== 3 || !complete
            ? "Incomplete departmental dossier."
            : reports.some(report => !report.ready) ? "Factory is not ready for migration." : undefined;
        if (failure) {
            // A batch failure has no migration run to publish its terminal state.
            if (events.length > 0) {
                const { sessionId, state } = events[0].data;
                await step.realtime.publish("dossier-failed", factoryChannel({ sessionId }).status, {
                    phase: "failed", state, message: failure, reports
                });
            }
            throw new NonRetriableError(failure);
        }

        await step.realtime.publish("dossier-activity", activityChannel({ sessionId: events[0].data.sessionId }).activity, {
            id: "dossier", stage: "dossier",
            lines: [{ speaker: "CONTROL", text: "All three reports batched and verified. Passing dossier to the director." }]
        });

        await step.sendEvent("submit-dossier", {
            name: "factory/reports.ready",
            data: {
                sessionId: events[0].data.sessionId,
                state: events[0].data.state,
                reports
            }
        });
    }
);