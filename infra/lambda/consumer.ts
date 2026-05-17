import { SQSEvent, SQSRecord } from 'aws-lambda';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

const region = process.env.AWS_REGION ?? 'us-east-1';
const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({ region }));
const s3 = new S3Client({ region });

const TABLE_NAME = process.env.DYNAMODB_TABLE_NAME!;
const S3_BUCKET = process.env.S3_BUCKET_NAME!;

interface SpanEvent {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  type: string;
  startTime: number;
  endTime: number;
  input: unknown;
  output?: unknown;
  error?: string;
  model?: string;
  projectId: string;
  status: string;
  latencyMs: number;
}

async function processRecord(record: SQSRecord): Promise<void> {
  const span: SpanEvent = JSON.parse(record.body);

  const PK = `TRACE#${span.traceId}`;
  const SK = `SPAN#${span.startTime}#${span.spanId}`;

  await dynamo.send(
    new PutCommand({
      TableName: TABLE_NAME,
      Item: {
        PK,
        SK,
        GSI1PK: `PROJECT#${span.projectId}`,
        traceId: span.traceId,
        spanId: span.spanId,
        parentSpanId: span.parentSpanId,
        type: span.type,
        startTime: span.startTime,
        endTime: span.endTime,
        error: span.error,
        model: span.model,
        projectId: span.projectId,
        status: span.status,
        latencyMs: span.latencyMs,
      },
    })
  );

  if (span.input !== undefined || span.output !== undefined) {
    const blob = { input: span.input, output: span.output };
    await s3.send(
      new PutObjectCommand({
        Bucket: S3_BUCKET,
        Key: `spans/${span.traceId}/${span.spanId}.json`,
        Body: JSON.stringify(blob),
        ContentType: 'application/json',
      })
    );
  }
}

export const handler = async (event: SQSEvent): Promise<void> => {
  const results = await Promise.allSettled(
    event.Records.map((record) => processRecord(record))
  );

  results.forEach((result, i) => {
    if (result.status === 'rejected') {
      console.error(`[consumer] Failed to process record ${i}:`, result.reason);
    }
  });
};
