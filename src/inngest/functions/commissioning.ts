import { inngest } from "../client";
import { activityChannel, type FactoryActivity } from "../factory-progress";
import type { DialogueLine } from "../../agents/personality";
import type { CommissioningSample } from "../commissioning-evidence";

const sessionKey = "event.data.sessionId";
const safetyId = "iteration-industries-commissioning-safety";
const pause = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

function activity(id: string, sample: CommissioningSample, message: string, speaker: DialogueLine["speaker"] = "CONTROL"): FactoryActivity {
    return { id: `commissioning-${id}`, stage: "commissioning", commissioning: sample,
        lines: [{ speaker, text: message }] };
}

// Stable IDs make a replay of a dispatch step harmless. These are internal
// events, not new public endpoints, and carry no real factory state.
function probeEvent(sessionId: string, lane: string, suffix: string, data: object = {}) {
    return { id: `commissioning-${sessionId}-${lane}-${suffix}`, name: `factory/commissioning.${lane}`,
        data: { sessionId, ...data } };
}

export const commissionFactory = inngest.createFunction({
    id: "commissioning",
    triggers: { event: "factory/commissioning.requested" },
    retries: 0
}, async ({ event, step }) => {
    const sessionId = event.data.sessionId as string;
    const channel = activityChannel({ sessionId }).activity;
    await step.realtime.publish("commissioning-started", channel, activity("started", { kind: "started" },
        "CPU demands four status checks, three permit revisions and a reminder. Control starts a bounded queue exercise."));
    await step.sendEvent("launch-isolated-exercises", [
        probeEvent(sessionId, "queue", "blocker", { job: "blocker" }),
        ...[1, 2, 3, 4].map(job => probeEvent(sessionId, "throttle", String(job), { job })),
        probeEvent(sessionId, "safety", "cancel", { mode: "cancel" })
    ]);
    // Send distinct event IDs so event deduplication cannot explain the result.
    // Keep the burst inside one measured durable step.
    const acceptedAt = await step.run("send-debounce-burst", async () => {
        const times: number[] = [];
        for (const pulse of [1, 2, 3]) {
            await inngest.send(probeEvent(sessionId, "debounce", String(pulse), { pulse }));
            times.push(Date.now());
        }
        return times;
    });
    await step.realtime.publish("debounce-burst-dispatched", channel,
        activity("debounce-dispatched", { kind: "debounce-dispatched", acceptedAt },
            "I sent the permit office three revisions. The previous revision was clearly taking too long.", "CPU"));
    await step.sleep("debounce-observation-window", "8s");
    const at = await step.run("record-observation-window", () => Date.now());
    await step.realtime.publish("debounce-observation-closed", channel,
        activity("debounce-closed", { kind: "debounce-closed", at },
            "Permit office observation window closed. Inspector compares the pulses and actual executions."));
});

export const commissioningDebounce = inngest.createFunction({
    id: "commissioning-debounce",
    triggers: { event: "factory/commissioning.debounce" },
    debounce: { key: sessionKey, period: "3s" },
    retries: 0
}, async ({ event, step, runId }) => {
    const startedAt = await step.run("record-permit-execution", () => Date.now());
    const pulse = event.data.pulse as number;
    await step.realtime.publish("permit-executed", activityChannel({ sessionId: event.data.sessionId }).activity,
        activity(`debounce-${runId}`, { kind: "debounce-run", startedAt, pulse, runId },
            `Permit office processed CPU revision ${pulse}; earlier updates can be coalesced.`));
});

export const commissioningThrottle = inngest.createFunction({
    id: "commissioning-throttle",
    triggers: { event: "factory/commissioning.throttle" },
    throttle: { key: sessionKey, limit: 1, period: "2s", burst: 1 },
    retries: 0
}, async ({ event, step, runId }) => {
    const startedAt = await step.run("record-meter-start", () => Date.now());
    const job = event.data.job as number;
    await step.realtime.publish("meter-started", activityChannel({ sessionId: event.data.sessionId }).activity,
        activity(`throttle-${runId}`, { kind: "throttle-start", startedAt, job, runId },
            `Status ping ${job}: Is it ready yet? The rate limiter finally let me through.`, "CPU"));
});

export const commissioningQueue = inngest.createFunction({
    id: "commissioning-queue",
    triggers: { event: "factory/commissioning.queue" },
    concurrency: { limit: 1, key: sessionKey },
    priority: { run: "event.data.job == 'urgent' ? 120 : 0" },
    retries: 0
}, async ({ event, step, runId }) => {
    const sessionId = event.data.sessionId as string;
    const job = event.data.job as "blocker" | "routine" | "urgent";
    // A durable sleep would release the concurrency slot. This bounded delay
    // INSIDE one step deliberately creates competing work for the scheduler.
    const window = await step.run("measure-exclusive-work", async () => {
        const startedAt = Date.now();
        let routineAcceptedAt: number | undefined, urgentAcceptedAt: number | undefined;
        if (job === "blocker") {
            await inngest.send(probeEvent(sessionId, "queue", "routine", { job: "routine" }));
            routineAcceptedAt = Date.now();
            await pause(300);
            await inngest.send(probeEvent(sessionId, "queue", "urgent", { job: "urgent" }));
            urgentAcceptedAt = Date.now();
            await pause(4000);
        } else {
            await pause(150);
        }
        return { startedAt, endedAt: Date.now(), routineAcceptedAt, urgentAcceptedAt };
    });
    await step.realtime.publish("queue-work-measured", activityChannel({ sessionId }).activity,
        activity(`queue-${runId}`, { kind: "queue-window", job, runId, ...window },
            `Exclusive queue: ${job === "routine" ? "CPU routine status check" : job === "urgent" ? "BUS urgent transport permit" : "RAM inventory audit"} occupied the slot for ${window.endedAt - window.startedAt} ms.`));
});

export const commissioningSafety = inngest.createFunction({
    id: "commissioning-safety",
    triggers: { event: "factory/commissioning.safety" },
    cancelOn: [{ event: "factory/commissioning.cancel", if: "async.data.sessionId == event.data.sessionId && event.data.mode == 'cancel'" }],
    retries: 0
}, async ({ event, step, runId }) => {
    const sessionId = event.data.sessionId as string;
    if (event.data.mode !== "cancel") return;
    await step.sleep("rehearsal-installation", "1s");
    await step.sendEvent("cancel-this-rehearsal", probeEvent(sessionId, "cancel", "rehearsal"));
    await step.sleep("would-install-next-part", "5s");
    await step.realtime.publish("unexpected-rehearsal-continuation", activityChannel({ sessionId }).activity,
        activity(`cancel-missed-${runId}`, { kind: "cancel-missed", runId }, "CPU reminder was not cancelled: another status ping escaped."));
});

// Only the terminal cancellation event confirms that the reminder stopped.
// Never publish a rehearsal lifecycle event to factoryChannel.status.
export const commissioningSafetyOutcome = inngest.createFunction({
    id: "commissioning-safety-outcome",
    triggers: { event: "inngest/function.cancelled", if: `event.data.function_id == '${safetyId}'` },
    retries: 0
}, async ({ event, step }) => {
    const data = event.data;
    const original = data.event?.data;
    if (data.function_id !== safetyId || typeof original?.sessionId !== "string" ||
        typeof data.run_id !== "string") return;
    const channel = activityChannel({ sessionId: original.sessionId }).activity;
    if (event.name === "inngest/function.cancelled" && original.mode === "cancel") {
        await step.realtime.publish("cancellation-confirmed", channel,
            activity(`cancelled-${data.run_id}`, { kind: "cancelled", runId: data.run_id },
                "I cancelled CPU’s scheduled reminder. Inngest confirmed it stopped; nobody needs another status ping.", "RAM"));
    }
});
