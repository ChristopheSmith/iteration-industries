// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { transferModule } from "../../src/factory";
import FactoryConsole from "../../src/app/FactoryConsole";
import { initial, sessionId, ramMoved, reconstructed, progress, status } from "./fixtures";

const { useRealtime } = vi.hoisted(() => ({ useRealtime: vi.fn() }));
vi.mock("inngest/react", () => ({ useRealtime }));
const capability = "test-session-capability";
const fetchMock = vi.fn<typeof fetch>();
const button = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const consoleElement = () => <FactoryConsole sessionId={sessionId} capability={capability} />;

function realtime(overrides: Record<string, unknown> = {}) {
    useRealtime.mockReturnValue({
        connectionStatus: "open", runStatus: undefined, messages: { all: [] },
        error: undefined, ...overrides
    });
}
function withPhase(phase: Parameters<typeof progress>[0], state = initial) {
    realtime({ messages: { all: [status(progress(phase, { state }))] } });
}
function response() { return Response.json({ success: true }, { status: 202 }); }

beforeEach(() => {
    useRealtime.mockReset();
    fetchMock.mockReset().mockImplementation(async () => response());
    vi.stubGlobal("fetch", fetchMock);
    realtime();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("Factory visitor controls", () => {
    it("renders the initial connected console with no spoiler or authorization controls", () => {
        render(consoleElement());
        expect(screen.getByText("LIVE CONNECTION")).toBeTruthy();
        expect(button("Start factory").disabled).toBe(false);
        expect(screen.queryByRole("button", { name: "Authorize" })).toBeNull();
        expect(screen.queryByText(/MISSION ACCOMPLISHED/)).toBeNull();
        expect(screen.queryByText(/index: 0/)).toBeNull();
    });
    it("disables Start and sends no request until connected", () => {
        realtime({ connectionStatus: "connecting" });
        const { rerender } = render(consoleElement());
        expect(button("Start factory").disabled).toBe(true);
        fireEvent.click(button("Start factory"));
        expect(fetchMock).not.toHaveBeenCalled();
        realtime();
        rerender(consoleElement());
        expect(button("Start factory").disabled).toBe(false);
    });
    it("scopes subscription and API authorization to this visitor", async () => {
        render(consoleElement());
        const args = useRealtime.mock.calls.at(-1)![0];
        expect(args.topics).toEqual(["status"]);
        expect(args.channel.name).toBe(`factory:${sessionId}`);
        fetchMock.mockResolvedValueOnce(Response.json({ key: "token" }));
        expect(await args.token()).toEqual({ key: "token" });
        expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
            `/api/factory/token?sessionId=${sessionId}`,
            { cache: "no-store", headers: { Authorization: `Bearer ${capability}` } }
        );
    });
    it("isolates radio activity and lifecycle from the authoritative migration", async () => {
        const radio = {
            connectionStatus: "open", runStatus: "failed",
            messages: { all: [
                { kind: "data", topic: "activity", data: {
                    id: "thinking-BUS", stage: "thinking", lines: [{ speaker: "BUS", text: "Checking the conveyor." }]
                } },
                { kind: "data", topic: "activity", data: {
                    id: "report-RAM", stage: "report", lines: [{ speaker: "RAM", text: "Inventory secured." }],
                    report: { role: "RAM", ready: true, message: "Ready" }
                } }
            ] }
        };
        useRealtime.mockImplementation(args => args.topics[0] === "activity" ? radio : {
            connectionStatus: "open", runStatus: "running", messages: { all: [status(progress("waiting-approval"))] }
        });
        const { container } = render(consoleElement());
        expect(screen.getByText("Checking the conveyor.")).toBeTruthy();
        expect(screen.getByText("Inventory secured.")).toBeTruthy();
        expect(screen.getByText("1/3 reports")).toBeTruthy();
        expect(button("Authorize")).toBeTruthy();
        expect(screen.queryByText(/Workflow failed/)).toBeNull();
        expect(screen.queryByText("MISSION ACCOMPLISHED")).toBeNull();
        expect(container.querySelector('[data-day="4"]')?.getAttribute("data-evidence")).toBe("active");
        expect(container.querySelector('[data-day="10"]')?.getAttribute("data-evidence")).toBe("configured");
        const args = useRealtime.mock.calls.find(([arg]) => arg.topics[0] === "activity")![0];
        expect(args.channel.name).toBe(`factory-activity:${sessionId}`);
        await args.token();
        expect(fetchMock).toHaveBeenCalledWith(`/api/factory/token?sessionId=${sessionId}&stream=activity`, {
            cache: "no-store", headers: { Authorization: `Bearer ${capability}` }
        });
    });
    it("allows core controls if the optional radio connection fails", () => {
        useRealtime.mockImplementation(args => args.topics[0] === "activity" ? {
            connectionStatus: "closed", messages: { all: [] }, error: new Error("Radio unavailable")
        } : { connectionStatus: "open", messages: { all: [] } });
        render(consoleElement());
        expect(button("Start factory").disabled).toBe(false);
        expect(screen.getByText("○ OFFLINE")).toBeTruthy();
    });
    it("sends only one start during repeated clicks while the request is pending", async () => {
        let finish!: (value: Response) => void;
        fetchMock.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
        render(consoleElement());
        const start = button("Start factory");
        fireEvent.click(start);
        fireEvent.click(start);
        expect(button("Starting…").disabled).toBe(true);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledWith("/api/factory/start", expect.objectContaining({
            method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${capability}` },
            body: JSON.stringify({ sessionId })
        }));
        await act(async () => { finish(response()); });
        expect(screen.getByText("Collecting departmental reports…")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Start factory" })).toBeNull();
        expect(screen.queryByText(/MISSION ACCOMPLISHED/)).toBeNull();
    });
    it.each([["Authorize", true], ["Deny", false]] as const)(
        "%s sends the correct approval without pretending it is a workflow transition", async (label, approved) => {
            withPhase("waiting-approval");
            render(consoleElement());
            fireEvent.click(button(label));
            await waitFor(() => expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
                "/api/factory/approve", expect.objectContaining({
                    body: JSON.stringify({ sessionId, approved })
                })
            ));
            expect(await screen.findByText(/Authorization sent/)).toBeTruthy();
            expect(screen.queryByText(/MISSION ACCOMPLISHED/)).toBeNull();
        }
    );
    it("sends a session-scoped stop and waits for real cancellation", async () => {
        withPhase("transferred", ramMoved);
        const { rerender, container } = render(consoleElement());
        fireEvent.click(button("Stop"));
        await screen.findByText(/Stop requested/);
        expect(fetchMock).toHaveBeenCalledExactlyOnceWith("/api/factory/stop", expect.objectContaining({
            body: JSON.stringify({ sessionId })
        }));
        realtime({ runStatus: "cancelled", messages: { all: [status(progress("transferred", { state: ramMoved }))] } });
        rerender(consoleElement());
        expect(screen.getByText("Migration cancelled.")).toBeTruthy();
        expect(screen.queryByText("MISSION ACCOMPLISHED")).toBeNull();
        expect(container.querySelector('[data-module="RAM"]')?.getAttribute("data-location")).toBe("1");
        expect(button("New session")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Stop" })).toBeNull();
    });
    it("recovers from a denied start request and lets the user retry", async () => {
        fetchMock.mockResolvedValueOnce(Response.json({ error: "Factory is busy." }, { status: 429 }));
        render(consoleElement());
        fireEvent.click(button("Start factory"));
        expect(await screen.findByText("Factory is busy.")).toBeTruthy();
        expect(button("Start factory").disabled).toBe(false);
        fireEvent.click(button("Start factory"));
        expect(await screen.findByText("Collecting departmental reports…")).toBeTruthy();
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    it("reports connection failure without starting any work", () => {
        realtime({ connectionStatus: "closed", error: new Error("Realtime unavailable") });
        render(consoleElement());
        expect(screen.getByText("Realtime unavailable")).toBeTruthy();
        expect(button("Start factory").disabled).toBe(true);
    });
    it("renders the actual reconstruction and index reveal only after completion", () => {
        withPhase("transferred", ramMoved);
        const { rerender, container } = render(consoleElement());
        expect(screen.queryByText("MISSION ACCOMPLISHED")).toBeNull();
        expect(container.querySelector("[data-current]")).toBeNull();
        withPhase("complete", reconstructed);
        rerender(consoleElement());
        expect(screen.getByText("MISSION ACCOMPLISHED")).toBeTruthy();
        expect(screen.getByText("index: 0 → 1")).toBeTruthy();
        expect(container.querySelector('[data-index="1"][data-current="true"]')).toBeTruthy();
        expect(screen.getByText(/You.re not the factory manager/)).toBeTruthy();
        expect(button("New session")).toBeTruthy();
    });
    it("a fresh visitor session does not inherit the prior completion", () => {
        withPhase("complete", reconstructed);
        const { unmount } = render(consoleElement());
        expect(screen.getByText("MISSION ACCOMPLISHED")).toBeTruthy();
        unmount();
        realtime();
        render(<FactoryConsole sessionId="12345678-1234-4abc-8abc-123456789abd" />);
        expect(screen.queryByText("MISSION ACCOMPLISHED")).toBeNull();
        expect(button("Start factory").disabled).toBe(false);
    });
    it("offers the bounded loop only on a confirmed checkpoint and sends separate authorization", async () => {
        const checkpoint = status(progress("complete", { state: reconstructed, canContinue: true }));
        realtime({ messages: { all: [checkpoint] } });
        const { rerender, container } = render(consoleElement());
        fireEvent.click(button("Run 4 more migrations"));
        await waitFor(() => expect(fetchMock).toHaveBeenCalledExactlyOnceWith("/api/factory/approve", expect.objectContaining({
            body: JSON.stringify({ sessionId, approved: true, intent: "continue" })
        })));
        expect(container.querySelector('[data-index="1"][data-current="true"]')).toBeTruthy();
        realtime({ messages: { all: [checkpoint, status(progress("cycle-complete", { state: reconstructed, automatic: true }))] } });
        rerender(consoleElement());
        expect(screen.queryByRole("button", { name: "Run 4 more migrations" })).toBeNull();
        expect(button("Stop")).toBeTruthy();
        expect(screen.getByText("ITERATION IN PROGRESS")).toBeTruthy();
    });
    it("reveals actual module locations in the array while the successor is assembled", () => {
        const checkpoint = status(progress("complete", { state: reconstructed, canContinue: true }));
        realtime({ messages: { all: [checkpoint] } });
        const { rerender, container } = render(consoleElement());
        const moved = transferModule(reconstructed, "CPU");
        realtime({ messages: { all: [checkpoint, status(progress("transferred", { state: moved, automatic: true }))] } });
        rerender(consoleElement());
        const source = container.querySelector('[data-index="1"][data-current="true"]');
        const successor = container.querySelector('[data-index="2"][data-receiving="true"]');
        expect(source?.querySelectorAll("[data-array-module]")).toHaveLength(2);
        expect(successor?.querySelector('[data-array-module="CPU"]')).toBeTruthy();
        expect(container.querySelectorAll("[data-array-module]")).toHaveLength(3);
        expect(screen.getByText("index: 0 → 1")).toBeTruthy();
    });

});
