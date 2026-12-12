import { Config } from "../../background/js/shared/config.js";
import { prefersReducedMotion } from "../utils/prefs.js";

/**
 * Latched hero-exit trigger for the radial background wave. Driven by the
 * existing hero IntersectionObserver, so it adds no observer or RAF of its
 * own. It fires on the downward 0.5 crossing and rearms at full visibility.
 */
export function createHeroWave({ grid, injectWave, isReduced = prefersReducedMotion }) {
    let previousRatio = null;
    let armed = false;

    function originFromGrid() {
        const bottom = grid?.cells?.at(-1);
        if (!bottom?.length) return null;
        return bottom[Math.floor(bottom.length / 2)];
    }

    return {
        onHeroRatio(ratio) {
            const crossing =
                armed && previousRatio !== null && previousRatio >= 0.5 && ratio < 0.5;

            if (crossing) {
                armed = false;
                const origin = originFromGrid();
                if (origin && !isReduced()) {
                    injectWave(
                        origin.x,
                        origin.y,
                        grid,
                        Config.wave.force.scroll,
                    );
                }
            }

            if (ratio >= 0.99) armed = true;
            previousRatio = ratio;
        },
    };
}
