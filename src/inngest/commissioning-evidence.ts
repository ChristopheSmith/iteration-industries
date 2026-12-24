/** Measurements from real, disposable scheduler jobs. No factory state here. */
export type CommissioningSample =
    | { kind: "started" }
    | { kind: "debounce-dispatched"; acceptedAt: number[] }
    | { kind: "debounce-run"; pulse: number; startedAt: number; runId: string }
    | { kind: "debounce-closed"; at: number }
    | { kind: "queue-window"; job: "blocker" | "routine" | "urgent"; startedAt: number; endedAt: number; runId: string; routineAcceptedAt?: number; urgentAcceptedAt?: number }
    | { kind: "throttle-dispatched"; submittedAt: number; acceptedAt: number; jobs: number[] }
    | { kind: "throttle-start"; job: number; startedAt: number; submittedAt: number; runId: string }
    | { kind: "cancelled"; runId: string }
    | { kind: "cancel-missed"; runId: string };

export const THROTTLE_PERIOD_MS = 5000;
export const THROTTLE_JOBS = [1, 2, 3, 4] as const;
const THROTTLE_TOLERANCE_MS = 1000;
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

    const throttleDispatch = samples.find(s => s.kind === "throttle-dispatched");
    const throttleRuns = samples.filter(s => s.kind === "throttle-start").sort((a, b) => a.startedAt - b.startedAt);
    const throttleGaps = throttleRuns.slice(1).map((s, i) => s.startedAt - throttleRuns[i].startedAt);
    const expectedJobs = new Set<number>(THROTTLE_JOBS);
    // Match the four actual executions to an acknowledged single batch,
    // even if the Realtime messages arrive out of order.
    const burstAccepted = Boolean(throttleDispatch &&
        Number.isFinite(throttleDispatch.submittedAt) &&
        Number.isFinite(throttleDispatch.acceptedAt) &&
        throttleDispatch.acceptedAt >= throttleDispatch.submittedAt &&
        throttleDispatch.jobs.length === expectedJobs.size &&
        new Set(throttleDispatch.jobs).size === expectedJobs.size &&
        throttleDispatch.jobs.every(job => expectedJobs.has(job)));
    const allThrottleRuns = Boolean(burstAccepted && throttleDispatch &&
        throttleRuns.length === expectedJobs.size &&
        new Set(throttleRuns.map(s => s.job)).size === expectedJobs.size &&
        new Set(throttleRuns.map(s => s.runId)).size === expectedJobs.size &&
        throttleRuns.every(s => expectedJobs.has(s.job) && s.runId &&
            s.submittedAt === throttleDispatch.submittedAt &&
            Number.isFinite(s.startedAt) &&
            s.startedAt >= s.submittedAt - THROTTLE_TOLERANCE_MS));
    // Two initial starts are allowed. Later capacity becomes available
    // cumulatively. Cloud code-entry times can have compressed adjacent
    // gaps if a worker is delayed. Check cumulative lower bounds and
    // an actual spread, not each adjacent gap or an exact grant time.
    const throttle = Boolean(allThrottleRuns && throttleDispatch &&
        throttleRuns[2].startedAt - throttleDispatch.submittedAt >= THROTTLE_PERIOD_MS - THROTTLE_TOLERANCE_MS &&
        throttleRuns[3].startedAt - throttleDispatch.submittedAt >= 2 * THROTTLE_PERIOD_MS - THROTTLE_TOLERANCE_MS &&
        throttleRuns[3].startedAt - throttleRuns[0].startedAt >= THROTTLE_PERIOD_MS - THROTTLE_TOLERANCE_MS);
    const throttlePending = burstAccepted && throttleRuns.length < expectedJobs.size;
    const releaseTimes = throttleDispatch ? throttleRuns.map(s => ((s.startedAt - throttleDispatch.submittedAt) / 1000).toFixed(2) + "s") : [];
    const cancellation = samples.some(s => s.kind === "cancelled") && !samples.some(s => s.kind === "cancel-missed");

    const details: Record<number, string | undefined> = {
        5: cancellation ? "Inngest confirmed cancellation of the rehearsal after its first durable sleep." : undefined,
        6: windows.length ? `${windows.length}/3 measured work windows. ${concurrency ? "No overlapping work in the shared queue." : "Awaiting non-overlapping windows."}` : undefined,
        7: throttleDispatch || throttleRuns.length ? `${burstAccepted ? "4 pings submitted together." : "Awaiting batch acknowledgement."} ${throttleRuns.length}/4 released. ${releaseTimes.length ? "Starts after dispatch: " + releaseTimes.join(", ") + ". " : ""}${throttleGaps.length ? "Adjacent gaps: " + throttleGaps.map(gap => (gap / 1000).toFixed(2) + "s").join(", ") + ". " : ""}${throttle ? "Observed delayed releases consistent with the 5s throttle." : throttlePending ? "Waiting for the remaining pings." : "Timing evidence not yet confirmed."}` : undefined,
        8: burst ? `3 distinct pulses accepted; ${debounceRuns.length} execution(s) received. ${debounce ? "Only final pulse 3 ran within the observation window." : closed ? "Final-pulse-only evidence not confirmed." : "Watching the quiet period."}` : undefined,
        10: windows.length ? `Measured order: ${orderedWindows.map(s => s.job).join(" → ")}. ${priority ? "Urgent overtook the previously accepted routine job." : "Waiting for priority evidence."}` : undefined
    };
    return { started, closed: Boolean(closed), debounce, concurrency, priority, throttle, throttlePending,
        throttleReleased: burstAccepted ? new Set(throttleRuns.filter(s => expectedJobs.has(s.job) && s.submittedAt === throttleDispatch?.submittedAt).map(s => s.job)).size : undefined,
        cancellation, details };
}
