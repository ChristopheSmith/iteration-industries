// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import FactoryFloor from "../../src/app/FactoryFloor";
import { initial, ramMoved, cpuMoved, allMoved, reconstructed } from "./fixtures";

afterEach(cleanup);

function locations(container: HTMLElement) {
    return Array.from(container.querySelectorAll("[data-module]"), element => [
        element.getAttribute("data-module"), Number(element.getAttribute("data-location"))
    ]);
}
describe("Factory assembly floor", () => {
    it("renders each of the three modules exactly once at plot zero", () => {
        const { container } = render(<FactoryFloor state={initial} complete={false} />);
        expect(locations(container)).toEqual([["CPU", 0], ["RAM", 0], ["BUS", 0]]);
        expect(screen.getByText(/Plot 000000/)).toBeTruthy();
        expect(screen.getByText(/Plot 000001/)).toBeTruthy();
    });
    it("moves only the modules whose authoritative locations changed", () => {
        const { container, rerender } = render(<FactoryFloor state={initial} complete={false} />);
        rerender(<FactoryFloor state={ramMoved} complete={false} />);
        expect(locations(container)).toEqual([["CPU", 0], ["RAM", 1], ["BUS", 0]]);
        rerender(<FactoryFloor state={cpuMoved} complete={false} />);
        expect(locations(container)).toEqual([["CPU", 1], ["RAM", 1], ["BUS", 0]]);
        rerender(<FactoryFloor state={allMoved} complete={false} />);
        expect(locations(container)).toEqual([["CPU", 1], ["RAM", 1], ["BUS", 1]]);
        expect(screen.getByText("RECEIVING")).toBeTruthy();
    });
    it("marks the reconstructed plot operational and preserves all modules", () => {
        const { container } = render(<FactoryFloor state={reconstructed} complete />);
        expect(locations(container)).toEqual([["CPU", 1], ["RAM", 1], ["BUS", 1]]);
        expect(screen.getByText("DECOMMISSIONED")).toBeTruthy();
        expect(screen.getByText("OPERATIONAL")).toBeTruthy();
        expect(screen.getByText(/Plot 000001/)).toBeTruthy();
    });
});
