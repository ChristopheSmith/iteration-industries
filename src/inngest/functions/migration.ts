
import { NonRetriableError } from "inngest";
import { inngest } from "../client";
import { directorAgent } from "./director";
import { planDialogue, planningDialogue } from "../../agents/personality";
import { validatePlan } from "../../agents/validatePlan";
import { activityChannel, factoryChannel } from "../factory-progress";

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

        const channel = factoryChannel({ sessionId: event.data.sessionId });

        await step.realtime.publish("reports-ready", channel.status, {
            phase: "reports-ready",
            state,
            message: "Departmental dossier received. Director reviewing plans.",
            reports: event.data.reports
        });

        const activity = activityChannel({ sessionId: event.data.sessionId }).activity;

        let acceptedRoute: ModuleKind[] | undefined;

        let feedback = "";

        // Director gets a maximum of three attempts.
        for (let attempt = 1; attempt <= 3; attempt++) {

            await step.realtime.publish(`director-thinking-${attempt}`, activity, {
                id: `planning-${attempt}`, stage: "planning", attempt, lines: planningDialogue(attempt)
            });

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

            await step.realtime.publish(`director-evaluation-${attempt}`, activity, {
                id: `evaluation-${attempt}`, stage: "evaluation", attempt, valid: evaluation.valid,
                lines: planDialogue(plan, evaluation)
            });

            if (evaluation.valid) {
                acceptedRoute = plan.route;
                await step.realtime.publish(`plan-accepted-${attempt}`, channel.status, {
                    phase: "waiting-approval",
                    state,
                    attempt,
                    plan,
                    message: "Migration plan approved by inspection. Awaiting authorization."
                });
                break;
            }

            feedback = evaluation.reason;
            await step.realtime.publish(`plan-rejected-${attempt}`, channel.status, {
                phase: "plan-rejected",
                state,
                attempt,
                plan,
                message: evaluation.reason
            });
        }

        // Fail fast if the planning budget was exhausted.
        if (!acceptedRoute) {
            await step.realtime.publish("planning-failed", channel.status, {
                phase: "failed",
                state,
                message: "No valid migration plan found after three attempts."
            });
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
            await step.realtime.publish("authorization-stopped", channel.status, {
                phase: "stopped",
                state,
                message: approval ? "Authorization denied." : "Authorization timed out."
            });
            return {
                status: "stopped",
                state
            };
        }

        // Prepare transportation infrastructure.
        await step.realtime.publish("preparing", channel.status, {
            phase: "preparing",
            state,
            message: "Authorization received. Preparing machinery."
        });
        await step.sleep("prepare-machinery", "2s");

        // Execute the accepted route.
        for (const moduleId of acceptedRoute) {

            state = await step.run(
                `transfer-${moduleId}`,
                () => transferModule(state, moduleId)
            );

            await step.realtime.publish(`moved-${moduleId}`, channel.status, {
                phase: "transferred",
                state,
                moduleId,
                message: `${moduleId} transferred to the receiving factory.`
            });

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

        await step.realtime.publish("migration-complete", channel.status, {
            phase: "complete",
            state,
            message: "Reconstruction complete. Index advanced."
        });

        return {
            status: "complete",
            state
        };
    }
);
