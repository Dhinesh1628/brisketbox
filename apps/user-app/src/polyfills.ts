// Small gaps in the phone's JavaScript environment that libraries expect to be filled.
const proc = (globalThis as { process?: { emitWarning?: (...a: unknown[]) => void } }).process;
if (proc && typeof proc.emitWarning !== 'function') proc.emitWarning = () => {};

export {};
