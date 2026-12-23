import { NonRetriableError } from "inngest";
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

        if (reports.length !== 3 || !complete) {
            throw new NonRetriableError(
                "Incomplete departmental dossier."
            );
        }

        if (reports.some(report => !report.ready)) {
            throw new NonRetriableError(
                "Factory is not ready for migration."
            );
        }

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