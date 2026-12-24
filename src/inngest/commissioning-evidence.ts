/** Measurements from real, disposable scheduler jobs. No factory state here. */
export type CommissioningSample =
    | { kind: "started" }
    | { kind: "debounce-dispatched"; acceptedAt: number[] }
    | { kind: "debounce-run"; pulse: number; startedAt: number; runId: string }
    | { kind: "debounce-closed"; at: number }
    | { kind: "queue-window"; job: "blocker" | "routine" | "urgent"; startedAt: number; endedAt: number; runId: string; routineAcceptedAt?: number; urgentAcceptedAt?: number }
    | { kind: "throttle-start"; job: number; startedAt: number; runId: string }
    | { kind: "cancelled"; runId: string }
    | { kind: "cancel-missed"; runId: string };

export const THROTTLE_PERIOD_MS = 2000;
export const DEBOUNCE_PERIOD_MS = 3000;
// Wall-clock observations of code entry (not scheduler trace timestamps).
// Allow small dispatch/step scheduling and clock differences.
const TOLERANCE_MS = 500;

export function evaluateCommissioning(samples: readonly CommissioningSample[]) {
    const started = samples.some(s => s.kind === "started");
    const closed = samples.find(s => s.kind === "debounce-closed");
    const burst = samples.find(s => s.kind === "debounce-dispatched");
    const debounceRuns = samples.filter(s => s.kind === "debounce-run");
    const lastAccepted = burst?.acceptedAt[2];
    const debounce = Boolean(burst && burst.acceptedAt.length === 3 &&
        burst.acceptedAt.every(Number.isFinite) &&
        burst.acceptedAt[0] <= burst.acceptedAt[1] && burst.acceptedAt[1] <= burst.acceptedAt[2] &&
        burst.acceptedAt[2] - burst.acceptedAt[0] < DEBOUNCE_PERIOD_MS - TOLERANCE_MS &&
        lastAccepted !== undefined && closed && closed.at - lastAccepted >= 6000 &&
        debounceRuns.length === 1 && debounceRuns[0].pulse === 3 &&
        debounceRuns[0].startedAt >= lastAccepted + DEBOUNCE_PERIOD_MS - TOLERANCE_MS &&
        debounceRuns[0].startedAt <= closed.at);

    const windows = samples.filter(s => s.kind === "queue-window");
    const blocker = windows.find(s => s.job === "blocker");
    const routine = windows.find(s => s.job === "routine");
    const urgent = windows.find(s => s.job === "urgent");
    const orderedWindows = [...windows].sort((a, b) => a.startedAt - b.startedAt);
    const queued = Boolean(blocker && routine && urgent && windows.length === 3 &&
        new Set(windows.map(s => s.runId)).size === 3 &&
        blocker.routineAcceptedAt !== undefined && blocker.urgentAcceptedAt !== undefined &&
        blocker.startedAt <= blocker.routineAcceptedAt &&
        blocker.routineAcceptedAt < blocker.urgentAcceptedAt &&
        blocker.urgentAcceptedAt < blocker.endedAt &&
        blocker.urgentAcceptedAt <= routine.startedAt && blocker.urgentAcceptedAt <= urgent.startedAt);
    const concurrency = queued && orderedWindows.every((s, i) =>
        s.startedAt < s.endedAt &&
        (i === 0 || orderedWindows[i - 1].endedAt <= s.startedAt));
    const priority = concurrency && Boolean(routine && urgent && urgent.startedAt < routine.startedAt);

    const throttleRuns = samples.filter(s => s.kind === "throttle-start").sort((a, b) => a.startedAt - b.startedAt);
    const throttleGaps = throttleRuns.slice(1).map((s, i) => s.startedAt - throttleRuns[i].startedAt);
    // The scheduler permits the initial limit + burst capacity (two).
    // Verify that the remaining two starts are paced, not just one delay.
    const throttle = throttleRuns.length === 4 &&
        new Set(throttleRuns.map(s => s.job)).size === 4 &&
        new Set(throttleRuns.map(s => s.runId)).size === 4 &&
        throttleGaps.slice(1).every(gap => gap >= THROTTLE_PERIOD_MS - TOLERANCE_MS) &&
        throttleRuns[3].startedAt - throttleRuns[0].startedAt >= 2 * THROTTLE_PERIOD_MS - TOLERANCE_MS;
    const cancellation = samples.some(s => s.kind === "cancelled") && !samples.some(s => s.kind === "cancel-missed");

    const details: Record<number, string | undefined> = {
        5: cancellation ? "Inngest confirmed cancellation of the rehearsal after its first durable sleep." : undefined,
        6: windows.length ? `${windows.length}/3 measured work windows. ${concurrency ? "No overlapping work in the shared queue." : "Awaiting non-overlapping windows."}` : undefined,
        7: throttleRuns.length ? `${throttleRuns.length}/4 starts. Observed gaps: ${throttleGaps.map(gap => (gap / 1000).toFixed(2) + "s").join(", ") || "waiting"}. Target: 2s after initial capacity of two (500ms measurement tolerance).` : undefined,
        8: burst ? `3 distinct pulses accepted; ${debounceRuns.length} execution(s) received. ${debounce ? "Only final pulse 3 ran within the observation window." : closed ? "Final-pulse-only evidence not confirmed." : "Watching the quiet period."}` : undefined,
        10: windows.length ? `Measured order: ${orderedWindows.map(s => s.job).join(" → ")}. ${priority ? "Urgent overtook the previously accepted routine job." : "Waiting for priority evidence."}` : undefined
    };
    return { started, closed: Boolean(closed), debounce, concurrency, priority, throttle, cancellation, details };
}
