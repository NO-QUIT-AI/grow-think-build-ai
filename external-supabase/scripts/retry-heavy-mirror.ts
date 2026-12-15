import { retryHeavyMirrorOutbox } from "../../src/lib/heavy-mirror.server";

// Trusted server/sandbox maintenance only; never import this file into the app UI.
// One bounded batch; invoke again to continue a larger backlog.
const result = await retryHeavyMirrorOutbox(100);
console.log(JSON.stringify(result));