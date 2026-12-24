
import { NonRetriableError } from "inngest";
import type { MigrationPlan } from "../../agents/types";
import { inngest } from "../client";
import { directorAgent, PLAN_REJECTED } from "./director";
import { planningDialogue } from "../../agents/personality";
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
            message: "Departmental dossier received. Director launching competing plans.",
            reports: event.data.reports
        });

        const activity = activityChannel({ sessionId: event.data.sessionId }).activity;

        let acceptedRoute: ModuleKind[] | undefined;
        let feedback = "";

        // First two candidates are truly independent, parallel invocations.
        // If neither is valid, allow one final attempt with their feedback.
        for (const attempts of [[1, 2], [3]]) {
            for (const attempt of attempts) {
                await step.realtime.publish(`director-thinking-${attempt}`, activity, {
                    id: `planning-${attempt}`, stage: "planning", attempt, lines: planningDialogue(attempt)
                });
            }

            const outcomes = await Promise.allSettled(attempts.map(attempt =>
                step.invoke(`request-plan-${attempt}`, {
                    function: directorAgent,
                    data: {
                        sessionId: event.data.sessionId,
                        attempt, state, reports: event.data.reports, feedback
                    },
                    timeout: "30s"
                })
            ));

            // Stable ordering makes selection deterministic even when candidates
            // finish out of order. Never use a rejected or unvalidated route.
            let selected: { attempt: number; plan: MigrationPlan } | undefined;
            const failures: string[] = [];
            for (const [i, outcome] of outcomes.entries()) {
                const attempt = attempts[i];
                if (outcome.status === "rejected") {
                    const raw = outcome.reason instanceof Error ? outcome.reason.message : String(outcome.reason);
                    const marker = raw.indexOf(PLAN_REJECTED);
                    const failedFast = marker >= 0;
                    const message = failedFast ? raw.slice(marker + PLAN_REJECTED.length).trim()
                        : "Candidate did not return a validated route.";
                    failures.push(message);
                    await step.realtime.publish(`plan-rejected-${attempt}`, channel.status, {
                        phase: "plan-rejected", state, attempt, failedFast, message
                    });
                    continue;
                }
                const plan = outcome.value;
                // Defence in depth: validate again at the authority boundary.
                const evaluation = await step.run(`confirm-plan-${attempt}`, () => validatePlan(state, plan.route));
                if (!evaluation.valid) {
                    failures.push(evaluation.reason);
                    await step.realtime.publish(`plan-rejected-${attempt}`, channel.status, {
                        phase: "plan-rejected", state, attempt, plan, message: evaluation.reason
                    });
                    continue;
                }
                selected ??= { attempt, plan };
            }

            if (selected) {
                const { attempt, plan } = selected;
                acceptedRoute = plan.route;
                await step.realtime.publish(`director-selection-${attempt}`, activity, {
                    id: `selected-${attempt}`, stage: "selection", lines: [
                        { speaker: "DIRECTOR", text: `Candidate ${attempt} wins. Move the parts in that order.` },
                        { speaker: "CONTROL", text: "Evaluation passed. Human authorization required." }
                    ]
                });
                await step.realtime.publish(`plan-accepted-${attempt}`, channel.status, {
                    phase: "waiting-approval", state, attempt, plan,
                    message: "Migration plan approved by inspection. Awaiting authorization."
                });
                break;
            }

            feedback = failures.join(" | ");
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
