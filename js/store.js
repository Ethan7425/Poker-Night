// Dispatch/subscribe store with in-memory undo. The single seam a future
// live-sync backend would plug into (see persistence.js).
(function (PN) {

const MAX_UNDO = 50;

function createStore(reducer, initialState) {
  let state = initialState;
  const undoStack = [];
  const listeners = new Set();

  function notify() {
    listeners.forEach((fn) => fn(state));
  }

  function dispatch(action) {
    if (action.type === 'UNDO') {
      if (!undoStack.length) return state;
      state = undoStack.pop();
      notify();
      return state;
    }

    const prev = state;
    const next = reducer(state, action);
    if (next !== prev) {
      // Undo never crosses back into setup or a previous game.
      if (action.type === 'RESET_GAME') undoStack.length = 0;
      else if (prev.meta.phase !== 'setup') undoStack.push(prev);
      if (undoStack.length > MAX_UNDO) undoStack.shift();
      state = next;
      notify();
    }
    return state;
  }

  function replaceState(newState) {
    state = newState;
    notify();
  }

  return {
    getState: () => state,
    dispatch,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    canUndo: () => undoStack.length > 0,
    replaceState,
  };
}

PN.createStore = createStore;

})(window.PN = window.PN || {});
