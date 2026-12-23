import { subscribe } from "inngest/realtime";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const base = "http://127.0.0.1:3000";
const sessionId = randomUUID();
const html = await fetch(base).then(r => r.text());
assert.match(html, /Factory operations/);
console.log("HTTP page rendered");

const tokenResponse = await fetch(base + "/api/factory/token?sessionId=" + sessionId);
assert.equal(tokenResponse.status, 200, await tokenResponse.clone().text());
const token = await tokenResponse.json();

async function post(action, data = {}) {
    const res = await fetch(base + "/api/factory/" + action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, ...data })
    });
    assert.equal(res.status, 202, await res.text());
}
let finish, fail;
const done = new Promise((resolve, reject) => {finish = resolve; fail=reject;});
const phases = [];
const stream = await subscribe({
    channel: "factory:" + sessionId, topics: ["status"],
    key: token.key, apiBaseUrl: token.apiBaseUrl, validate: false,
    onMessage(message) {
        if (message.kind !== "data") return;
        const data = message.data;
        console.log("LIVE", data.phase, data.moduleId ?? "", data.state.index);
        phases.push(data.phase);
        if (data.phase === "waiting-approval") setTimeout(() => post("approve", { approved: true }).catch(fail), 1500);
        if (data.phase === "complete") {
            try {
                assert.equal(data.state.index, 1);
                assert.equal(data.state.modules.length, 3);
                assert.ok(data.state.modules.every(m => m.location === 1));
                assert.deepEqual(phases, ["reports-ready", "plan-rejected", "waiting-approval", "preparing", "transferred", "transferred", "transferred", "complete"]);
                finish();
            } catch (e) { fail(e); }
        }
    },
    onError: fail
});
console.log("Realtime subscription established");
const timer = setTimeout(() => fail(new Error("Timed out waiting for completion")), 90000);
try {
    await post("start");
    await done;
    console.log("LIVE HTTP + INNGEST + REALTIME SMOKE PASSED");
} finally {
    clearTimeout(timer);
    stream.close();
}
