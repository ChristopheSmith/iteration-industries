import type { ReactNode } from "react";
import type { DialogueLine } from "../agents/personality";
import { deriveControlLine, deriveSchedulerBench, type ControlInput } from "./factory-control-view";
import styles from "./factory.module.css";

function Station({ name, primitive, children, state, controls }: {
    name: string; primitive: string; children: ReactNode; state?: string; controls: string;
}) {
    return (
        <div className={styles.controlStation} data-control={controls} data-state={state ?? "idle"}>
            <div className={styles.stationHead}><h3>{name}</h3><span>{primitive}</span></div>
            {children}
        </div>
    );
}

// Each actual event gets one physical-looking transit animation. Nothing in
// this component schedules work, changes a status or advances the real factory.
function Relay({ stamp, eventKey }: { stamp: string; eventKey?: string }) {
    return <div className={styles.relay} aria-hidden="true">
        <div className={styles.relayTrack}>
            {eventKey && <span key={eventKey} className={styles.relayPacket}/>}
        </div>
        <small>{stamp}</small>
    </div>;
}
function Speech({ line }: { line?: DialogueLine }) {
    if (!line) return null;
    return <div className={styles.controlSpeech} data-role={line.speaker}>
        <b>{line.speaker === "DIRECTOR" ? "DIR" : line.speaker}</b><span title={line.text}>“{line.text}”</span>
    </div>;
}

function MeetingRoom({ convened, speaker }: { convened: boolean; speaker?: DialogueLine["speaker"] }) {
    const seats = ["DIRECTOR", "CPU", "RAM", "BUS"] as const;
    return <div className={styles.meetingRoom} data-convened={convened} aria-hidden="true">
        <div className={styles.meetingDesk}><span className={styles.paperIcon}/><span className={styles.paperIcon}/></div>
        {seats.map(role => <div key={role} className={styles.meetingSeat} data-role={role} data-speaking={speaker === role && convened}>
            <span className={styles.clerkIcon}><i/></span>
            <small>{role === "DIRECTOR" ? "DIR" : role}</small>
        </div>)}
    </div>;
}

const reportLabels = {
    idle: "STANDBY", requested: "REQUESTED", working: "WORKING", received: "FILED", "not-ready": "NOT READY"
} as const;
const candidateLabels = {
    idle: "STANDBY", evaluating: "IN REVIEW", validated: "VALIDATED", rejected: "REJECTED",
    "failed-fast": "FAIL FAST", selected: "SELECTED"
} as const;
const gateLabels = {
    locked: "LOCKED", waiting: "AWAITING PERMIT", open: "PERMIT GRANTED", complete: "RELOCATION COMPLETE", halted: "OPERATIONS HALTED"
} as const;
const pingLabels = { idle: "—", queued: "QUEUED", released: "RELEASED", observed: "START SEEN" } as const;
const pulseLabels = { idle: "—", submitted: "SUBMITTED", executed: "PROCESSED", coalesced: "COALESCED", unconfirmed: "UNCONFIRMED" } as const;
const queueLabels = { blocker: "RAM audit", urgent: "BUS urgent", routine: "CPU routine" } as const;

export default function FactoryControl(props: ControlInput & { connected: boolean }) {
    const control = deriveControlLine(props);
    const bench = deriveSchedulerBench(props.entries);
    const { verification } = bench;
    const gate = control.gate;
    return (
        <section className={`${styles.panel} ${styles.controlPanel}`} aria-label="Live workflow diagram">
            <div className={styles.panelTitle}>
                <h2>Operations control <span className={styles.controlMark}>/ Inngest</span></h2>
                <span className={styles.controlConnection} data-live={props.connected}>{props.connected ? "● RECEIVING WORKFLOW TELEMETRY" : "○ TELEMETRY LIMITED"}</span>
            </div>
            <div className={styles.controlBody}>
                <div className={styles.controlSubhead}>
                    <h3>Migration control line</h3>
                    <span>Plot {String(control.source).padStart(6, "0")} → {String(control.source + 1).padStart(6, "0")}</span>
                </div>
                <div className={styles.controlLine} key={control.source} aria-label="Department requests, batch collection, evaluations, authorization and transfer">
                    <Station name="Work orders" controls="dispatch" primitive={control.source === 0 ? "Fan-out" : "Dossier refresh"}
                        state={control.dispatched ? "observed" : "idle"}>
                        <div className={styles.controlTickets}>
                            {control.reports.map(({ role, status }) => (
                                <div key={role} data-role={role} data-work-order={role} data-state={status} className={styles.controlTicket}>
                                    <span className={styles.clerkIcon} aria-hidden="true"><i/></span><b>{role}</b><small>{reportLabels[status]}</small>
                                    <div className={styles.clerkRoute} aria-hidden="true"><span className={styles.courier}><i/></span><span className={styles.routeMailbox}/></div>
                                </div>
                            ))}
                        </div>
                        <Relay stamp={control.dispatched ? control.source === 0 ? "WORK ORDERS ROUTED" : "DOSSIER REFRESHED" : "DISPATCH CHUTE"} eventKey={control.dispatched ? "dispatched" : undefined}/>
                        <Speech line={control.clerkQuote}/>
                        <p className={styles.controlNote}>{control.source === 0 ? "One order branches to three departments." : "Successor reviews its inherited dossier."}</p>
                    </Station>
                    <Station name="Collection tray" controls="batch" primitive={control.source === 0 ? "Batching" : "Dossier"}
                        state={control.batchFailed ? "rejected" : control.batchReady ? "observed" : control.reportCount ? "working" : "idle"}>
                        <div className={styles.documentTray} aria-label={`${control.reportCount} departmental documents received`}>
                            {control.reports.map(({ role, report }) => <div key={role} data-tray-role={role} data-filled={Boolean(report)}><span>{role}</span></div>)}
                        </div>
                        <strong className={styles.stationMetric} data-batch-count={control.reportCount}>{control.reportCount}/3</strong>
                        <Relay stamp={control.batchReady ? "DOSSIER FORWARDED" : "DOCUMENT INTAKE"} eventKey={control.batchReady ? "forwarded" : control.reportCount ? `filed-${control.reportCount}` : undefined}/>
                        <p className={styles.controlNote}>{control.batchFailed ? "Dossier rejected" : control.batchReady ? "Dossier verified and forwarded" : "Hold for every department"}</p>
                    </Station>
                    <Station name="Director's desk" controls="evaluation" primitive="Invoke · Score · Fail fast"
                        state={control.candidates.some(item => item.status === "selected") ? "observed" : control.candidates.some(item => item.status !== "idle") ? "working" : "idle"}>
                        <div className={styles.candidateRack}>
                            {control.candidates.map(candidate => (
                                <div key={candidate.attempt} className={styles.blueprint} data-candidate={candidate.attempt} data-state={candidate.status}
                                    title={candidate.reason ?? candidate.proposal}>
                                    <span>PLAN {candidate.attempt}</span><b>{candidateLabels[candidate.status]}</b>
                                    {candidate.proposal && <small>{candidate.proposal}</small>}
                                </div>
                            ))}
                        </div>
                        <MeetingRoom convened={control.candidates.some(candidate => candidate.status !== "idle")} speaker={control.meetingQuote?.speaker}/>
                        <Relay stamp={control.candidates.some(candidate => candidate.status === "selected") ? "PLAN SIGNED" : "REVIEW DESK"}
                            eventKey={control.candidates.some(candidate => candidate.status !== "idle") ? control.candidates.map(candidate => candidate.status).join("/") : undefined}/>
                        <Speech line={control.meetingQuote}/>
                    </Station>
                    <Station name="Authorization gate" controls="gate" primitive="Wait for event"
                        state={gate}>
                        <div className={styles.physicalGate} data-open={gate === "open" || gate === "complete"} aria-hidden="true">
                            <span className={styles.gatePillar}/><span className={styles.gateBarrier}/><span className={styles.gatePillar}/>
                            <i className={styles.gateLight}/>
                        </div>
                        <strong className={styles.gateLabel}>{gateLabels[gate]}</strong>
                        <Relay stamp={gate === "open" || gate === "complete" ? "PERMIT ON FILE" : gate === "waiting" ? "PERMIT REQUEST" : "PERMIT SLOT"}
                            eventKey={gate === "waiting" || gate === "open" || gate === "complete" ? gate : undefined}/>
                        <p className={styles.controlNote}>{gate === "waiting" ? "Only your authorization unlocks the conveyor." : gate === "open" && control.source > 0 ? "Continuation permit on file." : gate === "locked" ? "No movement before approval." : gate === "halted" ? "Gate secured." : "Authorized relocation."}</p>
                    </Station>
                    <Station name="Installation ledger" controls="ledger" primitive="Durable steps · Sleep"
                        state={props.settled ? "observed" : control.moving ? "working" : gate === "halted" ? "halted" : "idle"}>
                        <div className={styles.controlLedger}>
                            {control.transfers.map(({ role, delivered }) => <div key={role} data-ledger-role={role} data-delivered={delivered}><span aria-hidden="true">{delivered ? "✓" : "□"}</span><b>{role}</b><small>{delivered ? "DELIVERED" : "AT SOURCE"}</small></div>)}
                        </div>
                        <Relay stamp={props.settled ? "LEDGER SIGNED" : "DELIVERY RECEIPTS"} eventKey={props.settled ? "reconstructed" : control.transfers.some(item => item.delivered) ? control.transfers.filter(item => item.delivered).map(item => item.role).join("-") : undefined}/>
                        <p className={styles.controlNote}>{props.settled ? "Reconstruction confirmed." : control.moving ? "Transfer and installation pauses." : gate === "halted" ? "Ledger frozen at last location." : "Conveyor awaits permit."}</p>
                    </Station>
                </div>
                <div className={styles.controlSubhead}>
                    <h3>Scheduler test bench</h3>
                    <span>Disposable commissioning jobs · separate from migration</span>
                </div>
                <div className={styles.schedulerBench} aria-label="Measured commissioning exercises">
                    <Station name="CPU message conveyor" controls="throttle" primitive="Throttle"
                        state={verification.throttle ? "observed" : verification.throttlePending ? "working" : bench.submitted ? "unconfirmed" : bench.pings.some(ping => ping.status !== "idle") ? "working" : "idle"}>
                        <div className={styles.pingBelt}>
                            {bench.pings.map(ping => <div key={ping.job} className={styles.pingParcel} data-ping={ping.job} data-state={ping.status}>
                                <span className={styles.paperIcon} aria-hidden="true"/><b>#{ping.job}</b><small>{pingLabels[ping.status]}</small>
                                {ping.elapsed !== undefined && <small>{ping.elapsed.toFixed(1)}s</small>}
                            </div>)}
                        </div>
                        <p className={styles.controlNote}>{verification.throttleReleased !== undefined ? `${verification.throttleReleased}/4 pings released` : "Four pings, one metered channel"}{verification.throttle ? " · timing verified" : ""}</p>
                    </Station>
                    <Station name="Permit revisions" controls="debounce" primitive="Debounce"
                        state={verification.debounce ? "observed" : verification.closed ? "unconfirmed" : bench.pulses.some(p => p.status !== "idle") ? "working" : "idle"}>
                        <div className={styles.revisionRack}>
                            {bench.pulses.map(pulse => <div key={pulse.pulse} data-revision={pulse.pulse} data-state={pulse.status}><b>V{pulse.pulse}</b><small>{pulseLabels[pulse.status]}</small></div>)}
                        </div>
                        <p className={styles.controlNote}>{verification.debounce ? "Only the final revision ran." : verification.closed ? "Final-pulse evidence not confirmed." : "Permit waits for CPU to stop revising."}</p>
                    </Station>
                    <Station name="Shared workstation" controls="queue" primitive="Concurrency · Priority"
                        state={verification.concurrency && verification.priority ? "observed" : bench.windows.length >= 3 ? "unconfirmed" : bench.windows.length ? "working" : "idle"}>
                        <div className={styles.queueTrack} aria-label="Recorded execution order">
                            {[0, 1, 2].map(i => {
                                const window = bench.windows[i];
                                return <div key={i} data-queue-position={i + 1} data-queue-job={window?.job ?? "unobserved"}>
                                    <span>{i + 1}</span><b>{window ? queueLabels[window.job] : "Awaiting job"}</b><small>{window ? `${((window.endedAt - window.startedAt) / 1000).toFixed(2)}s` : "—"}</small>
                                </div>;
                            })}
                        </div>
                        <p className={styles.controlNote}>{verification.concurrency ? "One slot at a time." : bench.windows.length >= 3 ? "Exclusive work not confirmed." : "Awaiting measured work windows."} {verification.priority ? "CPU queued first; BUS overtook it." : ""}</p>
                    </Station>
                    <Station name="Emergency interlock" controls="cancellation" primitive="Sleep · Cancel"
                        state={verification.cancellation ? "observed" : bench.cancelMissed ? "unconfirmed" : verification.started ? "working" : "idle"}>
                        <div className={styles.interlock} data-confirmed={verification.cancellation}>
                            <div className={styles.interlockButton} aria-hidden="true"><span/></div>
                            <div><b>{verification.cancellation ? "REMINDER CUT" : bench.cancelMissed ? "NOT CONFIRMED" : verification.started ? "REHEARSAL" : "STANDBY"}</b><small>{verification.cancellation ? "Cancellation confirmed" : "Disposable reminder · no module movement"}</small></div>
                        </div>
                        <p className={styles.controlNote}>RAM's emergency solution to CPU's reminder.</p>
                    </Station>
                </div>
            </div>
        </section>
    );
}
