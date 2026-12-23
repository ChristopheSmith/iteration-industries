"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useRealtime, type ClientSubscriptionToken } from "inngest/react";
import { initializeFactory, type FactoryState, type ModuleKind } from "../factory";
import { factoryChannel, type FactoryProgress } from "../inngest/factory-progress";
import styles from "./factory.module.css";

const modules: ModuleKind[] = ["CPU", "RAM", "BUS"];
const moduleNames = {
    CPU: "Computational systems",
    RAM: "Memory systems",
    BUS: "Transport infrastructure"
};

function FactoryFloor({ state, complete }: { state: FactoryState; complete: boolean }) {
    const source = complete ? state.index - 1 : state.index;
    return (
        <div className={styles.floor}>
            <div className={styles.bayLabels}>
                <div>Plot {String(source).padStart(6, "0")} <span>{complete ? "DECOMMISSIONED" : "DISPATCH"}</span></div>
                <div>Plot {String(source + 1).padStart(6, "0")} <span>{complete ? "OPERATIONAL" : "RECEIVING"}</span></div>
            </div>
            <div className={styles.tracks}>
                {modules.map(id => {
                    const module = state.modules.find(item => item.id === id);
                    const moved = module?.location === source + 1;
                    return (
                        <div className={styles.track} key={id}>
                            <div className={styles.rail} />
                            <div className={styles.destination} />
                            {module && (
                                <div className={`${styles.machine} ${styles[id]} ${moved ? styles.moved : ""}`}>
                                    <div className={styles.machineName}><i /> {id}</div>
                                    <small>{moduleNames[id]}</small>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export default function FactoryConsole({ sessionId, capability }: { sessionId: string; capability?: string }) {
    const channel = useMemo(() => factoryChannel({ sessionId }), [sessionId]);
    const getToken = useCallback(async (): Promise<ClientSubscriptionToken> => {
        const response = await fetch(`/api/factory/token?sessionId=${sessionId}`, {
            cache: "no-store",
            headers: capability ? { Authorization: `Bearer ${capability}` } : {}
        });
        if (!response.ok) throw new Error((await response.json()).error ?? "Cannot connect to Inngest.");
        return response.json();
    }, [sessionId, capability]);

    const { connectionStatus, runStatus, messages, error } = useRealtime({
        channel,
        topics: ["status"] as const,
        token: getToken,
        pauseOnHidden: false,
        reconnect: !capability,
        autoCloseOnTerminal: false,
        historyLimit: 40
    });

    const [started, setStarted] = useState(false);
    const [pending, setPending] = useState(false);
    const [notice, setNotice] = useState("");
    const requestInFlight = useRef(false);
    const history = messages.all
        .filter(message => message.kind === "data" && message.topic === "status")
        .map(message => message.data as FactoryProgress);
    const latest = history.at(-1);
    const state = latest?.state ?? initializeFactory();
    const complete = latest?.phase === "complete";
    const terminal = complete || latest?.phase === "stopped" || latest?.phase === "failed" ||
        runStatus === "cancelled" || runStatus === "failed";
    const connected = connectionStatus === "open";
    const waiting = latest?.phase === "waiting-approval" && !terminal;
    const stoppingAllowed = !!latest && !terminal;
    const reports = history.find(item => item.reports)?.reports;
    // A send acknowledgment is not the same as a workflow transition.
    const visibleNotice = (notice.startsWith("Authorization sent.") && !waiting) ||
        (notice.startsWith("Stop requested.") && terminal) ? "" : notice;
    const status = runStatus === "cancelled" ? "Migration cancelled."
        : runStatus === "failed" ? "Workflow failed. Check the Inngest run."
        : latest?.message ?? (started ? "Collecting departmental reports…" : "Awaiting initialization.");

    async function send(action: "start" | "approve" | "stop", approved?: boolean) {
        if (requestInFlight.current) return;
        requestInFlight.current = true;
        setPending(true);
        setNotice("");
        try {
            const response = await fetch(`/api/factory/${action}`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...(capability ? { Authorization: `Bearer ${capability}` } : {})
                },
                body: JSON.stringify({ sessionId, ...(action === "approve" ? { approved } : {}) })
            });
            if (!response.ok) throw new Error((await response.json()).error ?? "Request failed");
            if (action === "start") setStarted(true);
            else if (action === "approve") {
                setNotice("Authorization sent. If it remains waiting, retry the decision.");
            } else setNotice("Stop requested. Waiting for cancellation.");
        } catch (error) {
            setNotice(error instanceof Error ? error.message : "Request failed.");
        } finally {
            setPending(false);
            requestInFlight.current = false;
        }
    }

    return (
        <main className={styles.console}>
            <header className={styles.header}>
                <div className={styles.wordmark}>II<span> / </span>ITERATION INDUSTRIES</div>
                <div className={styles.connection} data-connected={connected}>
                    <i /> {connected ? "LIVE CONNECTION" : connectionStatus.toUpperCase()}
                </div>
            </header>
            <section className={styles.intro}>
                <div>
                    <h1>Factory operations</h1>
                    <p>Migration &amp; reconstruction control</p>
                </div>
                <div className={styles.commands}>
                    {!started && !latest && (
                        <button disabled={!connected || pending} onClick={() => send("start")}>
                            {pending ? "Starting…" : "Start factory"}
                        </button>
                    )}
                    {waiting && (
                        <>
                            <button disabled={pending} onClick={() => send("approve", true)}>Authorize</button>
                            <button className={styles.secondary} disabled={pending} onClick={() => send("approve", false)}>Deny</button>
                        </>
                    )}
                    {stoppingAllowed && (
                        <button className={styles.secondary} disabled={pending} onClick={() => send("stop")}>Stop</button>
                    )}
                    {terminal && (
                        <button onClick={() => window.location.reload()}>New session</button>
                    )}
                </div>
            </section>
            <div className={styles.status} aria-live="polite">
                <span>{status}</span>
                <small>{visibleNotice || error?.message}</small>
            </div>
            <div className={styles.panels}>
                <section className={styles.panel}>
                    <div className={styles.panelTitle}>ASSEMBLY FLOOR</div>
                    <FactoryFloor state={state} complete={complete} />
                </section>
                <aside className={styles.panel}>
                    <div className={styles.panelTitle}>DEPARTMENTAL REPORTS</div>
                    <ul className={styles.reports}>
                        {modules.map(role => {
                            const report = reports?.find(item => item.role === role);
                            return (
                                <li key={role}>
                                    <b>{role}</b><span data-ready={report?.ready}>{report ? (report.ready ? "READY" : "NOT READY") : "PENDING"}</span>
                                    <p>{report?.message ?? "Awaiting dossier"}</p>
                                </li>
                            );
                        })}
                    </ul>
                </aside>
            </div>
            <section className={styles.panel}>
                <div className={styles.panelTitle}>OPERATIONS LOG</div>
                <ol className={styles.log} aria-live="polite">
                    {history.length === 0 && <li>No activity recorded.</li>}
                    {history.map((entry, index) => (
                        <li key={index}>
                            <span>{String(index + 1).padStart(2, "0")}</span>
                            <div>
                                {entry.attempt && <b>Plan {entry.attempt}: </b>}{entry.message}
                                {entry.plan && (
                                    <small>{entry.plan.route.join(" → ")} · {entry.plan.reasoning}</small>
                                )}
                            </div>
                        </li>
                    ))}
                </ol>
            </section>
            {complete && (
                <section className={styles.reveal} aria-live="polite">
                    <span>MISSION ACCOMPLISHED</span>
                    <code>index: {state.index - 1} → {state.index}</code>
                    <p>Three departments. One director. One integer increment.</p>
                </section>
            )}
        </main>
    );
}
