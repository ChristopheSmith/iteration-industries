import { activityChannel } from "../factory-progress";
import { departmentThinking, departmentDialogue } from "../../agents/personality";
import { inngest } from "../client";
import { mockDepartmentAgent } from "../../agents/mock";
import type { ModuleKind } from "../../factory";

export const departmentAgent = inngest.createFunction(
    {
        id: "department-agent",

        triggers: {
            event: "factory/department.requested"
        },

        concurrency: {
            limit: 1,
            key: "event.data.sessionId"
        },

        throttle: {
            limit: 1,
            period: "1s"
        },

        priority: {
            run: "event.data.role == 'BUS' ? 120 : 0"
        }
    },

    async ({ event, step }) => {

        const channel = activityChannel({ sessionId: event.data.sessionId });
        const role = event.data.role as ModuleKind;
        await step.realtime.publish("department-thinking", channel.activity, {
            id: `thinking-${role}`, stage: "thinking", lines: departmentThinking(role)
        });

        const report = await step.run(
            "generate-report",
            () => mockDepartmentAgent(
                event.data.role as ModuleKind
            )
        );

        await step.sendEvent("submit-report", {
            name: "factory/department.completed",
            data: {
                sessionId: event.data.sessionId,
                state: event.data.state,
                report
            }
        });

        await step.realtime.publish("department-report", channel.activity, {
            id: `report-${role}`, stage: "report", report, lines: departmentDialogue(report)
        });

        return report;
    }
);