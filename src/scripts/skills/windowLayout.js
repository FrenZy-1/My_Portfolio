/**
 * Minimal Hyprland-style dwindle layout: each newly inserted window splits
 * the previously inserted tile along its longer axis. Pure so the geometry
 * can be tested without a DOM.
 */
export function computeDwindleLayout(ids, bounds, focusId = null) {
    const order = [...ids];
    if (focusId && order.includes(focusId)) {
        order.splice(order.indexOf(focusId), 1);
        order.push(focusId);
    }
    if (order.length === 0) return new Map();

    const gap = Math.max(0, bounds.gap ?? 0);
    const result = new Map([
        [
            order[0],
            { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
        ],
    ]);

    function split(rect) {
        if (rect.width >= rect.height) {
            const width = Math.max(0, (rect.width - gap) / 2);
            return [
                { ...rect, width },
                { ...rect, x: rect.x + width + gap, width },
            ];
        }
        const height = Math.max(0, (rect.height - gap) / 2);
        return [
            { ...rect, height },
            { ...rect, y: rect.y + height + gap, height },
        ];
    }

    for (let index = 1; index < order.length; index++) {
        const parentId = order[index - 1];
        const [first, second] = split(result.get(parentId));
        result.set(parentId, first);
        result.set(order[index], second);
    }

    return result;
}
