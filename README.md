# TraceLit

AI agent observability platform — Datadog for LLM agents.

## Structure

- `dashboard/` — Next.js 14 web app (App Router, TypeScript, Tailwind)
- `sdk/` — `tracelit-sdk` npm package for instrumenting AI agents
- `analysis-worker/` — Python Django worker (coming soon)
- `infra/` — AWS infrastructure scripts

## Quick Start

```bash
npm install
cd dashboard && npm run dev
```

## SDK Usage

```typescript
import { TraceLitSDK } from 'tracelit-sdk';

const sdk = new TraceLitSDK({
  projectId: 'my-project',
  ingestUrl: 'http://localhost:3000/api/ingest',
});

const traceId = sdk.startTrace();
const result = await sdk.trackLLMCall(
  () => callClaude(prompt),
  { traceId, model: 'claude-sonnet-4-20250514' }
);
```
