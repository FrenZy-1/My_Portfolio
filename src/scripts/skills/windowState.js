/** Visual state derived from window state, with no redundant flags. */
export function windowVisualState({ closed, floating, id, maximizedId }) {
    if (closed) return "closed";
    if (maximizedId === id) return "maximized";
    if (maximizedId !== null) return "minimized";
    if (floating) return "floating";
    return "tiled";
}

/** Maximizing one window minimizes the others; closing is unaffected. */
export function nextMaximizedId(currentId, targetId) {
    return currentId === targetId ? null : targetId;
}
