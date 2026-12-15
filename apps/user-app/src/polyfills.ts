import { LogBox } from 'react-native';

// Small gaps in the phone's JavaScript environment that libraries expect to be filled.
const proc = (globalThis as { process?: { emitWarning?: (...a: unknown[]) => void } }).process;
if (proc && typeof proc.emitWarning !== 'function') proc.emitWarning = () => {};

// react-three-fiber still uses THREE.Clock, which three now warns about on every start. Nothing to do on our side.
if (__DEV__) LogBox.ignoreLogs(['THREE.Clock: This module has been deprecated']);

export {};
