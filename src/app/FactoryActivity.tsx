import { personalities } from "../agents/personality";
import type { FactoryActivity as Activity, FactoryProgress } from "../inngest/factory-progress";
import type { FactoryState } from "../factory";
import { MAX_MIGRATIONS } from "../factory/iteration";
import { deriveActivity, primitiveEvidence } from "./factory-activity-view";
import styles from "./factory.module.css";

export function RadioRoom({ activity, latest, started, terminal, connected }: {
    activity: ReturnType<typeof deriveActivity>;
    latest?: FactoryProgress;
    started: boolean;
    terminal: boolean;
    connected: boolean;
}) {
    const { entries, agents, reportCount } = activity;
    const processing = started && !terminal && !latest;
    return (
        <section className={styles.panel}>
            <div className={styles.panelTitle}>
                <h2>Department radio</h2>
                <span className={styles.radioLabel} data-live={connected}>{connected ? "● LIVE" : "○ OFFLINE"}</span>
            </div>
            <div className={styles.radioMeta}>
                <span>Scripted agents · latest first</span>
                <b>{reportCount}/3 reports</b>
            </div>
            <div className={styles.agentRoster}>
                {agents.map(({ role, report, thinking }) => (
                    <div key={role} className={styles.agentCard} data-role={role} data-thinking={thinking && !terminal} title={report?.message ?? personalities[role].trait}>
                        <span className={styles.agentIcon} aria-hidden="true">{role === "CPU" ? "▦" : role === "RAM" ? "▤" : "⇄"}</span>
                        <div><b>{role}</b><small>{personalities[role].title}</small></div>
                        <span className={styles.agentState}>{report ? (report.ready ? "READY" : "NOT READY") : thinking && !terminal ? "WORKING" : "STANDBY"}</span>
                    </div>
                ))}
                <div className={styles.agentCard} data-role="DIRECTOR" title={personalities.DIRECTOR.trait}>
                    <span className={styles.agentIcon} aria-hidden="true">▣</span>
                    <div><b>DIR</b><small>Executive office</small></div>
                    <span className={styles.agentState}>{terminal ? "STANDBY" : latest?.phase === "waiting-approval" || latest?.phase === "preparing" || latest?.phase === "transferred" ? "SIGNED" : latest ? "REVIEW" : "STANDBY"}</span>
                </div>
            </div>
            {processing && (
                <div className={styles.radioWaiting} role="status">
                    <div className={styles.batchMeter} aria-hidden="true">{[0, 1, 2].map(slot => <i key={slot} data-filled={slot < reportCount} />)}</div>
                    <span>{reportCount === 3 ? "Waiting for the dossier batch…" : "Receiving departmental transmissions…"}</span>
                </div>
            )}
            <ol className={styles.transmissions} aria-label="Agent conversation" aria-live="polite">
                {entries.length === 0 && <li className={styles.radioEmpty}>No transmissions. Start the factory to open departmental communications.</li>}
                {[...entries].reverse().map(entry => (
                    <li className={styles.transmission} key={entry.id} data-activity={entry.stage}>
                        {entry.attempt !== undefined && <div className={styles.attempt}>{entry.index ? `PLOT ${entry.index} · ` : ""}PLAN {entry.attempt}{entry.valid !== undefined && <span data-valid={entry.valid}>{entry.valid ? "PASSED" : "REJECTED"}</span>}</div>}
                        {entry.lines.map((line, i) => (
                            <div key={i} className={styles.dialogue} data-role={line.speaker}>
                                <b>{line.speaker === "DIRECTOR" ? "DIR" : line.speaker}</b><p>{line.text}</p>
                            </div>
                        ))}
                    </li>
                ))}
            </ol>
        </section>
    );
}

export function WorkflowInspector({ entries, history, waiting, terminal, cancelled }: {
    entries: readonly Activity[];
    history: readonly FactoryProgress[];
    waiting: boolean; terminal: boolean; cancelled: boolean;
}) {
    const steps = primitiveEvidence(entries, history, waiting, terminal, cancelled);
    const labels = { pending: "NOT REACHED", configured: "CONFIGURED", active: "IN PROGRESS", observed: "OBSERVED" };
    return (
        <section className={styles.panel} aria-label="Inngest workflow inspector">
            <div className={styles.panelTitle}><h2>12 Days of Weird Workflows</h2><span>{steps.filter(item => item.evidence === "observed").length}/12 observed</span></div>
            <p className={styles.inspectorNote}>Live migration and disposable commissioning checks · expand a card for measured evidence and source code.</p>
            <div className={styles.primitiveGrid}>
                {steps.map(step => (
                    <details key={step.day} className={styles.primitive} data-day={step.day} data-evidence={step.evidence}>
                        <summary><span className={styles.day}>{String(step.day).padStart(2, "0")}</span><span><b>{step.name}</b><small>{labels[step.evidence]}{step.progress ? ` · ${step.progress}` : ""}</small></span></summary>
                        <p>{step.detail}</p>
                        {step.observation && <p className={styles.observation}>{step.observation}</p>}
                        {step.sources.map(source => (
                            <a className={styles.sourceLink} key={source} href={`https://github.com/ChristopheSmith/iteration-industries/blob/main/src/inngest/${source}`} target="_blank" rel="noopener noreferrer">
                                <code>src/inngest/{source} ↗</code>
                            </a>
                        ))}
                    </details>
                ))}
            </div>
        </section>
    );
}

export function IndexReveal({ state, running, halted, canContinue, pending, onContinue, onStop, notice }: {
    state: FactoryState; running: boolean; halted: boolean; canContinue: boolean;
    pending: boolean; onContinue: () => void; onStop: () => void; notice: string;
}) {
    // A schematic horizon: draw each actual module at its authoritative site,
    // including when the original and successor are both partially occupied.
    const { index, modules } = state;
    const at = (plot: number) => modules.filter(module => module.location === plot);
    const first = Math.max(0, index - 2);
    return (
        <section className={styles.reveal} aria-label="The iterator revealed">
            <div className={styles.revealHead}><span>{halted ? "ITERATOR HALTED" : running ? "ITERATION IN PROGRESS" : "MISSION ACCOMPLISHED"}</span><span>CAMERA / PULLBACK</span></div>
            <div className={styles.horizon}>
                <div className={styles.horizonTitle}><b>sites[]</b><span>Confirmed iterator: {String(index).padStart(6, "0")}</span></div>
                <div className={styles.horizonViewport} aria-hidden="true">
                    <div className={styles.horizonGrid}>
                        {Array.from({ length: 96 }, (_, plot) => {
                            const parts = at(plot);
                            return (
                                <div key={plot} className={styles.horizonPlot}
                                    data-current={plot === index} data-occupied={parts.length > 0}
                                    data-receiving={plot === index + 1 && parts.length > 0} data-vacated={plot < index}>
                                    {parts.length > 0 && <div className={styles.horizonMachine}>{parts.map(part => <i key={part.id} data-role={part.id} />)}</div>}
                                </div>
                            );
                        })}
                    </div>
                    <span className={styles.horizonEllipsis}>···</span>
                </div>
                <p className={styles.horizonCaption}>One factory, three modules. Empty sites stretch beyond the frame.</p>
            </div>
            <div className={styles.arrayWindow} aria-label="Illustration of an array and the iterator's new position">
                {Array.from({ length: 6 }, (_, offset) => first + offset).map(plot => {
                    const parts = at(plot);
                    const receiving = plot === index + 1 && parts.length > 0;
                    return (
                        <div className={styles.arrayCell} data-index={plot} data-current={plot === index} data-receiving={receiving} data-vacated={plot < index} key={plot}>
                            <span className={styles.arrayMarker}>{plot === index ? "▼ i" : plot < index ? "VACATED" : receiving ? "RECEIVING" : "EMPTY"}</span>
                            <div className={styles.miniFactory} aria-hidden="true">{parts.map(part => <i key={part.id} data-array-module={part.id} data-role={part.id} />)}</div>
                            <b>[{plot}]</b>
                        </div>
                    );
                })}
            </div>
            <div className={styles.punchlineReveal}>
                <p>Three departments. One director. All that machinery, just to execute:</p>
                <strong className={styles.increment}>i++;</strong>
                <code aria-live="polite">index: {index - 1} → {index}</code>
                <p className={styles.punchline}>You're not the factory manager. You're the iterator.</p>
                <pre>{`for (let i = 0; i < sites.length; i++)\n    migrateFactory(i);`}</pre>
            </div>
            <div className={styles.loopControls}>
                <span aria-live="polite">{index}/{MAX_MIGRATIONS} relocations completed this session</span>
                {canContinue && <button type="button" disabled={pending} onClick={onContinue}>Run {MAX_MIGRATIONS - 1} more migrations</button>}
                {running && <button type="button" disabled={pending} onClick={onStop}>Stop</button>}
                {canContinue && <p>Authorize the successor to repeat the process automatically, with new plans each time. Public demo limit: {MAX_MIGRATIONS} relocations.</p>}
                {index >= MAX_MIGRATIONS && <p>The iterator has reached this session's safety limit. The array does not end here.</p>}
                {notice && <p role="status">{notice}</p>}
            </div>
        </section>
    );
}
