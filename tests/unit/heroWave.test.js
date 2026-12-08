import { describe, expect, it, vi } from "vitest";

import { Config } from "../../src/background/js/shared/config.js";
import { createHeroWave } from "../../src/scripts/background/heroWave.js";

const grid = {
    cells: [
        [{ x: 20, y: 20 }],
        [
            { x: 20, y: 860 },
            { x: 635, y: 860 },
            { x: 1250, y: 860 },
        ],
    ],
};

describe("hero-exit radial wave", () => {
    it("fires once per downward 0.5 crossing from the bottom row centre", () => {
        const inject = vi.fn();
        const wave = createHeroWave({ grid, injectWave: inject });

        wave.onHeroRatio(1);
        wave.onHeroRatio(0.9);
        wave.onHeroRatio(0.4);
        wave.onHeroRatio(0.1);

        expect(inject).toHaveBeenCalledTimes(1);
        expect(inject).toHaveBeenCalledWith(
            635,
            860,
            grid,
            Config.wave.force.scroll,
        );
    });

    it("rearms only at full visibility", () => {
        const inject = vi.fn();
        const wave = createHeroWave({ grid, injectWave: inject });

        wave.onHeroRatio(1);
        wave.onHeroRatio(0.4);
        wave.onHeroRatio(0.7);
        wave.onHeroRatio(0.3);
        expect(inject).toHaveBeenCalledTimes(1);

        wave.onHeroRatio(1);
        wave.onHeroRatio(0.3);
        expect(inject).toHaveBeenCalledTimes(2);
    });

    it("does not inject for reduced motion or an empty grid", () => {
        const inject = vi.fn();
        const reduced = createHeroWave({
            grid,
            injectWave: inject,
            isReduced: () => true,
        });
        reduced.onHeroRatio(1);
        reduced.onHeroRatio(0.2);
        expect(inject).not.toHaveBeenCalled();

        const empty = createHeroWave({
            grid: { cells: [] },
            injectWave: inject,
        });
        empty.onHeroRatio(1);
        empty.onHeroRatio(0.2);
        expect(inject).not.toHaveBeenCalled();
    });
});
