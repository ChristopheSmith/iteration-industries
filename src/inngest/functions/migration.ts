
import { NonRetriableError } from "inngest";
import { inngest } from "../client";
import { directorAgent } from "./director";
import { validatePlan } from "../../agents/validatePlan";

import {
    transferModule,
    advanceFactory,
    type ModuleKind,
    type FactoryState
} from "../../factory";


export const migrateFactory = inngest.createFunction(
    {
        id: "migrate-factory",

        triggers: {
            event: "factory/reports.ready"
        },

        cancelOn: [
            {
                event: "factory/stop",
                if: "async.data.sessionId == event.data.sessionId"
            }
        ]
    },

    async ({ event, step }) => {

        let state: FactoryState = event.data.state;

        let acceptedRoute: ModuleKind[] | undefined;

        let feedback = "";

        // Director gets a maximum of three attempts.
        for (let attempt = 1; attempt <= 3; attempt++) {

            const plan = await step.invoke(
                `request-plan-${attempt}`,
                {
                    function: directorAgent,
                    data: {
                        attempt,
                        state,
                        reports: event.data.reports,
                        feedback
                    }
                }
            );

            const evaluation = await step.run(
                `validate-plan-${attempt}`,
                () => validatePlan(state, plan.route)
            );

            // Record the real evaluation in Inngest.
            await step.score(
                `score-plan-${attempt}`,
                {
                    name: "valid-migration-plan",
                    value: evaluation.valid
                }
            );

            if (evaluation.valid) {
                acceptedRoute = plan.route;
                break;
            }

            feedback = evaluation.reason;
        }

        // Fail fast if the planning budget was exhausted.
        if (!acceptedRoute) {
            throw new NonRetriableError(
                "No valid migration plan found."
            );
        }

        // Require user authorization.
        const approval = await step.waitForEvent(
            "await-authorization",
            {
                event: "factory/approved",
                match: "data.sessionId",
                timeout: "2m"
            }
        );

        if (!approval || approval.data.approved !== true) {
            return {
                status: "stopped",
                state
            };
        }

        // Prepare transportation infrastructure.
        await step.sleep("prepare-machinery", "2s");

        // Execute the accepted route.
        for (const moduleId of acceptedRoute) {

            state = await step.run(
                `transfer-${moduleId}`,
                () => transferModule(state, moduleId)
            );

            await step.sleep(
                `install-${moduleId}`,
                "2s"
            );
        }

        // Accomplish the incredibly important mission.
        state = await step.run(
            "advance-factory",
            () => advanceFactory(state)
        );

        return {
            status: "complete",
            state
        };
    }
);
