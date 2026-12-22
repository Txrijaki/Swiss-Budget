import { registerRootComponent } from 'expo';
import App from './App';

// Hermes fallback for plain JSON state cloning used in js/core/state.mjs.
if (typeof globalThis.structuredClone !== 'function') {
  globalThis.structuredClone = (value) =>
    value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

registerRootComponent(App);
