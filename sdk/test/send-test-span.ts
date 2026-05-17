import { TraceLitSDK } from '../src/index';

const sdk = new TraceLitSDK({
  projectId: 'test-project',
  ingestUrl: process.env.INGEST_URL ?? 'http://localhost:3000/api/ingest',
});

async function main() {
  const traceId = sdk.startTrace();
  console.log(`\nStarting trace: ${traceId}\n`);

  // Span 1: LLM call that succeeds
  console.log('[1/3] Sending LLM call (success)...');
  await sdk.trackLLMCall(
    async () => {
      await new Promise((r) => setTimeout(r, 50));
      return { content: 'The capital of France is Paris.' };
    },
    {
      traceId,
      model: 'claude-sonnet-4-20250514',
      input: { prompt: 'What is the capital of France?' },
    }
  );
  console.log('      Sent.');

  // Span 2: Tool call that succeeds
  console.log('[2/3] Sending tool call (success)...');
  await sdk.trackToolCall(
    async () => {
      await new Promise((r) => setTimeout(r, 30));
      return { results: ['Paris - Wikipedia', 'Paris Travel Guide'] };
    },
    {
      traceId,
      input: { tool: 'web_search', query: 'Paris France' },
    }
  );
  console.log('      Sent.');

  // Span 3: LLM call that fails
  console.log('[3/3] Sending LLM call (error)...');
  await sdk.trackLLMCall(
    async () => {
      await new Promise((r) => setTimeout(r, 20));
      throw new Error('Rate limit exceeded: 429 Too Many Requests');
    },
    {
      traceId,
      model: 'claude-sonnet-4-20250514',
      input: { prompt: 'Summarize the search results.' },
    }
  );
  console.log('      Sent.');

  console.log(`\nAll 3 spans sent for trace ${traceId}`);
  console.log('Check SQS in the AWS console to confirm messages arrived.\n');
}

main().catch(console.error);
