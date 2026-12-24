import { personalities } from "../agents/personality";
import type { FactoryActivity as Activity, FactoryProgress } from "../inngest/factory-progress";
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
                        {entry.attempt !== undefined && <div className={styles.attempt}>PLAN {entry.attempt}{entry.valid !== undefined && <span data-valid={entry.valid}>{entry.valid ? "PASSED" : "REJECTED"}</span>}</div>}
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

export function IndexReveal({ index }: { index: number }) {
    // An illustrative array window, not a new simulated population of factories.
    const first = Math.max(0, index - 2);
    return (
        <section className={styles.reveal} aria-live="polite">
            <div className={styles.revealHead}><span>MISSION ACCOMPLISHED</span><span>CAMERA / WIDE ANGLE</span></div>
            <div className={styles.arrayWindow} aria-label="Illustration of an array and the iterator's new position">
                {Array.from({ length: 5 }, (_, offset) => first + offset).map(plot => (
                    <div className={styles.arrayCell} data-index={plot} data-current={plot === index} key={plot}>
                        <span className={styles.arrayMarker}>{plot === index ? "▼ i" : plot === index - 1 ? "PREVIOUS" : " "}</span>
                        <div className={styles.miniFactory} aria-hidden="true"><i /><i /><i /></div>
                        <b>[{plot}]</b>
                    </div>
                ))}
            </div>
            <code>index: {index - 1} → {index}</code>
            <p>Three departments. One director. One integer increment.</p>
            <p className={styles.punchline}>You're not the factory manager. You're the iterator.</p>
            <pre>{`for (let i = 0; i < sites.length; i++)\n    migrateFactory(i);`}</pre>
        </section>
    );
}
