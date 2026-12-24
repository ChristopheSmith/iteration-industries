"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRealtime, type ClientSubscriptionToken } from "inngest/react";
import { activityChannel, factoryChannel } from "../inngest/factory-progress";
import FactoryFloor from "./FactoryFloor";
import { RadioRoom, WorkflowInspector, IndexReveal } from "./FactoryActivity";
import { deriveActivity } from "./factory-activity-view";
import { deriveFactoryView } from "./factory-view-state";
import styles from "./factory.module.css";

export default function FactoryConsole({ sessionId, capability }: { sessionId: string; capability?: string }) {
    const channel = useMemo(() => factoryChannel({ sessionId }), [sessionId]);
    const radio = useMemo(() => activityChannel({ sessionId }), [sessionId]);
    const fetchToken = useCallback(async (stream: "status" | "activity"): Promise<ClientSubscriptionToken> => {
        const response = await fetch(`/api/factory/token?sessionId=${sessionId}${stream === "activity" ? "&stream=activity" : ""}`, {
            cache: "no-store",
            headers: capability ? { Authorization: `Bearer ${capability}` } : {}
        });
        if (!response.ok) throw new Error((await response.json()).error ?? "Cannot connect to Inngest.");
        return response.json();
    }, [sessionId, capability]);

    const getToken = useCallback(() => fetchToken("status"), [fetchToken]);
    const getActivityToken = useCallback(() => fetchToken("activity"), [fetchToken]);

    const radioStream = useRealtime({
        channel: radio,
        topics: ["activity"] as const,
        token: getActivityToken,
        pauseOnHidden: false,
        reconnect: !capability,
        autoCloseOnTerminal: false,
        historyLimit: 100 // Retain the complete bounded commissioning sample set.
    });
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
        waiting, stoppingAllowed, visibleNotice, status
    } = deriveFactoryView({
        messages: messages.all, connectionStatus, runStatus, started, notice
    });

    const activity = deriveActivity(radioStream.messages.all, history);
    const radioConnected = radioStream.connectionStatus === "open";
    // Do not dispatch before both subscriptions have had a chance to connect.
    // If the optional radio fails, core controls still work.
    const radioReady = radioConnected || radioStream.connectionStatus === "closed" || Boolean(radioStream.error);

    const revealRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (complete) {
            const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
            revealRef.current?.scrollIntoView?.({ behavior: reduced ? "instant" : "smooth", block: "nearest" });
        }
    }, [complete]);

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
                        <button disabled={!connected || !radioReady || pending} onClick={() => send("start")}>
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
                    <div className={styles.panelTitle}><h2>Assembly floor</h2><span>{state.modules.filter(module => module.location === (complete ? state.index : state.index + 1)).length}/3 delivered</span></div>
                    <FactoryFloor state={state} complete={complete} active={started && !terminal} phase={latest?.phase} />
                </section>
                <RadioRoom activity={activity} latest={latest} started={started} terminal={terminal} connected={radioConnected} />
            </div>
            {complete && <div ref={revealRef}><IndexReveal index={state.index} /></div>}
            <WorkflowInspector entries={activity.entries} history={history} waiting={waiting} terminal={terminal} cancelled={runStatus === "cancelled"} />
            <section className={styles.panel}>
                <div className={styles.panelTitle}><h2>Operations log</h2></div>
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
        </main>
    );
}
