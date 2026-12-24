import { NonRetriableError } from "inngest";
import { inngest } from "../client";
import { mockDirectorAgent } from "../../agents/mock";
import { validatePlan } from "../../agents/validatePlan";
import { planDialogue } from "../../agents/personality";
import { activityChannel } from "../factory-progress";

// The Director can run several independent candidate branches. Each receives
// the same immutable state snapshot and simulates its own proposed route.
export const PLAN_REJECTED = "PLAN_REJECTED:";

export const directorAgent = inngest.createFunction(
    {
        id: "director-agent",
        triggers: { event: "factory/plan.requested" },
        retries: 2
    },
    async ({ event, step }) => {
        const { attempt, state, sessionId } = event.data;
        const plan = await step.run("propose-plan", () => mockDirectorAgent(attempt, state.index));
        const evaluation = await step.run("validate-candidate", () => validatePlan(state, plan.route));

        // Score the actual simulated result before terminating a bad branch.
        await step.score("score-candidate", { name: "valid-migration-plan", value: evaluation.valid });
        await step.realtime.publish("candidate-evaluation", activityChannel({ sessionId }).activity, {
            id: state.index === 0 ? `evaluation-${attempt}` : `cycle-${state.index}-evaluation-${attempt}`, stage: "evaluation", attempt, valid: evaluation.valid, index: state.index,
            lines: planDialogue(plan, evaluation)
        });

        if (!evaluation.valid) {
            // This candidate, not the parent migration, fails without retrying.
            throw new NonRetriableError(`${PLAN_REJECTED} ${evaluation.reason}`);
        }
        return plan;
    }
);
