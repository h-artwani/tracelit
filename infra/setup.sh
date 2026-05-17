#!/bin/bash
set -e

AWS_REGION="us-east-1"
AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
S3_BUCKET_NAME="tracelit-blobs-${AWS_ACCOUNT_ID}"
SQS_QUEUE_NAME="tracelit-spans"
DYNAMODB_TABLE_NAME="tracelit-traces"
RESOURCES_FILE="$(dirname "$0")/resources.txt"

echo "=== TraceLit AWS Infrastructure Setup ==="
echo "Account ID: $AWS_ACCOUNT_ID"
echo "Region:     $AWS_REGION"
echo ""

# ── SQS ──────────────────────────────────────────────────────────────────────
echo "Creating SQS queue: $SQS_QUEUE_NAME..."
SQS_RESULT=$(aws sqs create-queue \
  --queue-name "$SQS_QUEUE_NAME" \
  --region "$AWS_REGION" \
  --output json)
SQS_URL=$(echo "$SQS_RESULT" | python3 -c "import sys,json; print(json.load(sys.stdin)['QueueUrl'])")
SQS_ARN=$(aws sqs get-queue-attributes \
  --queue-url "$SQS_URL" \
  --attribute-names QueueArn \
  --query 'Attributes.QueueArn' \
  --output text \
  --region "$AWS_REGION")
echo "  URL: $SQS_URL"
echo "  ARN: $SQS_ARN"

# ── DynamoDB ──────────────────────────────────────────────────────────────────
echo ""
echo "Creating DynamoDB table: $DYNAMODB_TABLE_NAME..."
DYNAMO_RESULT=$(aws dynamodb create-table \
  --table-name "$DYNAMODB_TABLE_NAME" \
  --attribute-definitions \
    AttributeName=PK,AttributeType=S \
    AttributeName=SK,AttributeType=S \
    AttributeName=GSI1PK,AttributeType=S \
  --key-schema \
    AttributeName=PK,KeyType=HASH \
    AttributeName=SK,KeyType=RANGE \
  --global-secondary-indexes '[
    {
      "IndexName": "GSI1",
      "KeySchema": [{"AttributeName":"GSI1PK","KeyType":"HASH"}],
      "Projection": {"ProjectionType":"ALL"}
    }
  ]' \
  --billing-mode PAY_PER_REQUEST \
  --region "$AWS_REGION" \
  --output json 2>&1 || true)

# If table already exists, just fetch its ARN
DYNAMO_ARN=$(aws dynamodb describe-table \
  --table-name "$DYNAMODB_TABLE_NAME" \
  --query 'Table.TableArn' \
  --output text \
  --region "$AWS_REGION")
echo "  ARN: $DYNAMO_ARN"

# ── S3 ────────────────────────────────────────────────────────────────────────
echo ""
echo "Creating S3 bucket: $S3_BUCKET_NAME..."
# us-east-1 is the S3 default and must NOT include LocationConstraint
if [ "$AWS_REGION" = "us-east-1" ]; then
  aws s3api create-bucket --bucket "$S3_BUCKET_NAME" --region "$AWS_REGION" --output json 2>&1 || true
else
  aws s3api create-bucket \
    --bucket "$S3_BUCKET_NAME" \
    --region "$AWS_REGION" \
    --create-bucket-configuration LocationConstraint="$AWS_REGION" \
    --output json 2>&1 || true
fi
S3_ARN="arn:aws:s3:::${S3_BUCKET_NAME}"
echo "  ARN: $S3_ARN"

# ── Write resources.txt ───────────────────────────────────────────────────────
echo ""
echo "Writing resource references to $RESOURCES_FILE..."
cat > "$RESOURCES_FILE" <<EOF
# TraceLit AWS Resources
# Generated: $(date -u +"%Y-%m-%dT%H:%M:%SZ")
# Account: $AWS_ACCOUNT_ID
# Region: $AWS_REGION

SQS_QUEUE_NAME=$SQS_QUEUE_NAME
SQS_QUEUE_URL=$SQS_URL
SQS_QUEUE_ARN=$SQS_ARN

DYNAMODB_TABLE_NAME=$DYNAMODB_TABLE_NAME
DYNAMODB_TABLE_ARN=$DYNAMO_ARN

S3_BUCKET_NAME=$S3_BUCKET_NAME
S3_BUCKET_ARN=$S3_ARN
EOF

echo ""
echo "=== Setup complete ==="
cat "$RESOURCES_FILE"
