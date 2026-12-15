import { defineSchedule, hourly, registerWorkflows } from "@lovable.dev/workflows-sdk";
import { externalMirrorRetry } from "./external-mirror-retry";

const hourlyExternalMirrorRetry = defineSchedule({
  id: "hourly-external-mirror-retry",
  workflow: externalMirrorRetry,
  cadence: hourly(),
  timeZone: "UTC",
  input: {},
  overlapPolicy: "skip",
  enabled: true,
});

export default registerWorkflows({
  workflows: [externalMirrorRetry],
  triggers: [hourlyExternalMirrorRetry],
});
