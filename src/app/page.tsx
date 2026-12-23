
"use client";

import { useState } from "react";

export default function Home() {

    const [status, setStatus] = useState(
        "Factory awaiting initialization."
    );

    const [starting, setStarting] = useState(false);

    async function startFactory() {

        setStarting(true);
        setStatus("Initializing factory...");

        try {

            const response = await fetch(
                "/api/factory/start",
                {
                    method: "POST"
                }
            );

            if (!response.ok) {
                throw new Error("Request failed");
            }

            const result = await response.json();

            setStatus(
                `Factory request accepted: ${result.sessionId}`
            );

        } catch {

            setStatus("Unable to initialize factory.");

        } finally {

            setStarting(false);

        }
    }

    return (
        <main>
            <h1>Iteration Industries</h1>

            <p>{status}</p>

            <button
                onClick={startFactory}
                disabled={starting}
            >
                {starting
                    ? "Initializing..."
                    : "Start Factory"}
            </button>
        </main>
    );
}
