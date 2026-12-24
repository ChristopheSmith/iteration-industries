
import { NonRetriableError } from "inngest";
import type { MigrationPlan } from "../../agents/types";
import { inngest } from "../client";
import { directorAgent, PLAN_REJECTED } from "./director";
import { iterationDialogue, planningDialogue } from "../../agents/personality";
import { mockDepartmentAgent } from "../../agents/mock";
import { CONTINUATION_TIMEOUT, MAX_MIGRATIONS } from "../../factory/iteration";
import type { DepartmentReport } from "../../agents/types";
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

        let reports: DepartmentReport[] = event.data.reports;

        // No new start event, no client-supplied state, and no unbounded
        // recursion. The server controls the maximum number of migrations.
        for (let round = 0; round < MAX_MIGRATIONS; round++) {
            const sourceIndex = state.index;
            const key = (name: string) => round === 0 ? name : `cycle-${sourceIndex}-${name}`;
            if (round > 0) {
                reports = await step.run(key("refresh-dossier"), () =>
                    (["CPU", "RAM", "BUS"] as const).map(role => mockDepartmentAgent(role)));
                await step.realtime.publish(key("reopen-dossier"), activityChannel({ sessionId: event.data.sessionId }).activity, {
                    id: key("reopen-dossier"), index: sourceIndex, stage: "dossier", lines: iterationDialogue(sourceIndex)
                });
            }
            await step.realtime.publish(key("reports-ready"), channel.status, {
                phase: "reports-ready",
                state,
                message: "Departmental dossier received. Director launching competing plans.",
                reports
            });

            const activity = activityChannel({ sessionId: event.data.sessionId }).activity;

            let acceptedRoute: ModuleKind[] | undefined;
            let feedback = "";

            // First two candidates are truly independent, parallel invocations.
            // If neither is valid, allow one final attempt with their feedback.
            for (const attempts of [[1, 2], [3]]) {
                for (const attempt of attempts) {
                    await step.realtime.publish(key(`director-thinking-${attempt}`), activity, {
                        id: key(`planning-${attempt}`), index: sourceIndex, stage: "planning", attempt, lines: planningDialogue(attempt)
                    });
                }

                const outcomes = await Promise.allSettled(attempts.map(attempt =>
                    step.invoke(key(`request-plan-${attempt}`), {
                        function: directorAgent,
                        data: {
                            sessionId: event.data.sessionId,
                            attempt, state, reports, feedback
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
                        await step.realtime.publish(key(`plan-rejected-${attempt}`), channel.status, {
                            phase: "plan-rejected", state, attempt, failedFast, message
                        });
                        continue;
                    }
                    const plan = outcome.value;
                    // Defence in depth: validate again at the authority boundary.
                    const evaluation = await step.run(key(`confirm-plan-${attempt}`), () => validatePlan(state, plan.route));
                    if (!evaluation.valid) {
                        failures.push(evaluation.reason);
                        await step.realtime.publish(key(`plan-rejected-${attempt}`), channel.status, {
                            phase: "plan-rejected", state, attempt, plan, message: evaluation.reason
                        });
                        continue;
                    }
                    selected ??= { attempt, plan };
                }

                if (selected) {
                    const { attempt, plan } = selected;
                    acceptedRoute = plan.route;
                    await step.realtime.publish(key(`director-selection-${attempt}`), activity, {
                        id: key(`selected-${attempt}`), index: sourceIndex, stage: "selection", lines: [
                            { speaker: "DIRECTOR", text: `Candidate ${attempt} wins. Move the parts in that order.` },
                            { speaker: "CONTROL", text: round === 0 ? "Evaluation passed. Human authorization required." : "Evaluation passed. Existing continuation authorization covers this iteration." }
                        ]
                    });
                    await step.realtime.publish(key(`plan-accepted-${attempt}`), channel.status, {
                        phase: round === 0 ? "waiting-approval" : "preparing", state, attempt, plan,
                        automatic: round > 0,
                        message: round === 0 ? "Migration plan approved by inspection. Awaiting authorization." : "Migration plan approved by inspection under continuation authorization."
                    });
                    break;
                }

                feedback = failures.join(" | ");
            }

            // Fail fast if the planning budget was exhausted.
            if (!acceptedRoute) {
                await step.realtime.publish(key("planning-failed"), channel.status, {
                    phase: "failed",
                    state,
                    message: "No valid migration plan found after three attempts."
                });
                throw new NonRetriableError(
                    "No valid migration plan found."
                );
            }

            // Require user authorization.
            const approval = round === 0 ? await step.waitForEvent(
                key("await-authorization"),
                {
                    event: "factory/approved",
                    match: "data.sessionId",
                    timeout: "2m"
                }
            ) : { data: { approved: true } };

            if (!approval || approval.data.approved !== true) {
                await step.realtime.publish(key("authorization-stopped"), channel.status, {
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
            await step.realtime.publish(key("preparing"), channel.status, {
                phase: "preparing",
                state,
                message: round === 0 ? "Authorization received. Preparing machinery." : "Continuation authorized. Preparing the next relocation.",
                automatic: round > 0
            });
            await step.sleep(key("prepare-machinery"), "2s");

            // Execute the accepted route.
            for (const moduleId of acceptedRoute) {

                state = await step.run(
                    key(`transfer-${moduleId}`),
                    () => transferModule(state, moduleId)
                );

                await step.realtime.publish(key(`moved-${moduleId}`), channel.status, {
                    phase: "transferred",
                    state,
                    automatic: round > 0,
                    moduleId,
                    message: `${moduleId} transferred to the receiving factory.`
                });

                await step.sleep(
                    key(`install-${moduleId}`),
                    "2s"
                );
            }

            // Accomplish the incredibly important mission.
            state = await step.run(
                key("advance-factory"),
                () => advanceFactory(state)
            );

            const finalRound = round === MAX_MIGRATIONS - 1;
            await step.realtime.publish(key("migration-complete"), channel.status, {
                phase: round === 0 || finalRound ? "complete" : "cycle-complete",
                state,
                canContinue: round === 0 && !finalRound,
                automatic: round > 0 && !finalRound,
                message: finalRound ? "Reconstruction complete. Session iteration limit reached."
                    : "Reconstruction complete. Index advanced."
            });

            if (round === 0 && !finalRound) {
                // The first mission is complete. Doing any more work requires a
                // separate user decision on the same authenticated session.
                const continuation = await step.waitForEvent(key("await-continuation"), {
                    event: "factory/continue",
                    match: "data.sessionId",
                    timeout: CONTINUATION_TIMEOUT
                });
                if (!continuation || continuation.data.approved !== true) {
                    await step.realtime.publish(key("continuation-closed"), channel.status, {
                        phase: "complete", state, canContinue: false,
                        message: "Reconstruction complete. Continuation window closed."
                    });
                    break;
                }
                await step.realtime.publish(key("continuation-authorized"), channel.status, {
                    phase: "cycle-complete", state, canContinue: false, automatic: true,
                    message: "Continuation authorized. Successor will repeat the process four more times."
                });
            }
            if (!finalRound) await step.sleep(key("handoff"), "2s");

        }

        return {
            status: "complete",
            state
        };
    }
);
