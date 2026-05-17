export interface TraceLitConfig {
  projectId: string;
  ingestUrl: string;
}

export interface SpanEvent {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  type: 'llm_call' | 'tool_call' | 'agent_step';
  startTime: number;
  endTime: number;
  input: unknown;
  output?: unknown;
  error?: string;
  model?: string;
  projectId: string;
  status: 'success' | 'error';
  latencyMs: number;
}

interface TrackOptions {
  traceId: string;
  parentSpanId?: string;
  input?: unknown;
  model?: string;
}

export class TraceLitSDK {
  private readonly projectId: string;
  private readonly ingestUrl: string;

  constructor(config: TraceLitConfig) {
    this.projectId = config.projectId;
    this.ingestUrl = config.ingestUrl;
  }

  startTrace(): string {
    return crypto.randomUUID();
  }

  async trackLLMCall<T>(
    fn: () => Promise<T>,
    options: TrackOptions
  ): Promise<T | undefined> {
    const spanId = crypto.randomUUID();
    const startTime = Date.now();
    let output: T | undefined;
    let error: string | undefined;
    let status: 'success' | 'error' = 'success';

    try {
      output = await fn();
      return output;
    } catch (err) {
      status = 'error';
      error = err instanceof Error ? err.message : String(err);
      return undefined;
    } finally {
      const endTime = Date.now();
      await this.emit({
        traceId: options.traceId,
        spanId,
        parentSpanId: options.parentSpanId,
        type: 'llm_call',
        startTime,
        endTime,
        input: options.input,
        output,
        error,
        model: options.model,
        projectId: this.projectId,
        status,
        latencyMs: endTime - startTime,
      });
    }
  }

  async trackToolCall<T>(
    fn: () => Promise<T>,
    options: TrackOptions
  ): Promise<T | undefined> {
    const spanId = crypto.randomUUID();
    const startTime = Date.now();
    let output: T | undefined;
    let error: string | undefined;
    let status: 'success' | 'error' = 'success';

    try {
      output = await fn();
      return output;
    } catch (err) {
      status = 'error';
      error = err instanceof Error ? err.message : String(err);
      return undefined;
    } finally {
      const endTime = Date.now();
      await this.emit({
        traceId: options.traceId,
        spanId,
        parentSpanId: options.parentSpanId,
        type: 'tool_call',
        startTime,
        endTime,
        input: options.input,
        output,
        error,
        projectId: this.projectId,
        status,
        latencyMs: endTime - startTime,
      });
    }
  }

  private async emit(span: SpanEvent): Promise<void> {
    try {
      await fetch(this.ingestUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(span),
      });
    } catch {
      // Never throw — SDK must not crash the caller's agent
    }
  }
}
