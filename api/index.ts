import { createApp } from "../server/_core/app";

// Vercel Node.js serverless entrypoint. The Express app is created once per
// cold start and reused across invocations of the same instance.
export default createApp();
