"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useRealtime, type ClientSubscriptionToken } from "inngest/react";
import type { ModuleKind } from "../factory";
import { factoryChannel } from "../inngest/factory-progress";
import FactoryFloor from "./FactoryFloor";
import { deriveFactoryView } from "./factory-view-state";
import styles from "./factory.module.css";

const modules: ModuleKind[] = ["CPU", "RAM", "BUS"];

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
    const {
        history, latest, state, complete, terminal, connected,
        waiting, stoppingAllowed, reports, visibleNotice, status
    } = deriveFactoryView({
        messages: messages.all, connectionStatus, runStatus, started, notice
    });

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
