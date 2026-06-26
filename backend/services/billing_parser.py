import pandas as pd
import io
import json
from typing import Dict, Any, List, Tuple
from datetime import datetime
import logging

logger = logging.getLogger(__name__)

SERVICE_DISPLAY_NAMES = {
    "AmazonEC2": "Amazon EC2",
    "AmazonS3": "Amazon S3",
    "AmazonRDS": "Amazon RDS",
    "AmazonCloudFront": "Amazon CloudFront",
    "AWSLambda": "AWS Lambda",
    "AmazonDynamoDB": "Amazon DynamoDB",
    "AmazonElastiCache": "Amazon ElastiCache",
    "AmazonEKS": "Amazon EKS",
    "AmazonECS": "Amazon ECS",
    "AWSGlue": "AWS Glue",
    "AmazonSageMaker": "Amazon SageMaker",
    "AmazonRedshift": "Amazon Redshift",
    "AmazonRoute53": "Amazon Route 53",
    "AWSDataTransfer": "AWS Data Transfer",
    "AmazonVPC": "Amazon VPC",
    "AWSSecretsManager": "AWS Secrets Manager",
    "AmazonSNS": "Amazon SNS",
    "AmazonSQS": "Amazon SQS",
    "AmazonCloudWatch": "Amazon CloudWatch",
    "AWSCloudTrail": "AWS CloudTrail",
    "AWSKeyManagementService": "AWS KMS",
    "AmazonECR": "Amazon ECR",
    "AmazonOpenSearchService": "Amazon OpenSearch",
    "AmazonMSK": "Amazon MSK",
    "AWSStepFunctions": "AWS Step Functions",
}

REQUIRED_COLUMNS_VARIANTS = [
    # AWS CUR format
    {
        "service": "lineItem/ProductCode",
        "cost": "lineItem/UnblendedCost",
        "usage_amount": "lineItem/UsageAmount",
        "usage_type": "lineItem/UsageType",
        "resource_id": "lineItem/ResourceId",
        "region": "product/region",
        "start_date": "lineItem/UsageStartDate",
        "end_date": "lineItem/UsageEndDate",
        "line_item_type": "lineItem/LineItemType",
        "description": "lineItem/LineItemDescription",
        "operation": "lineItem/Operation",
        "instance_type": "product/instanceType",
    },
    # Simplified format
    {
        "service": "ProductCode",
        "cost": "UnblendedCost",
        "usage_amount": "UsageAmount",
        "usage_type": "UsageType",
        "resource_id": "ResourceId",
        "region": "Region",
        "start_date": "UsageStartDate",
        "end_date": "UsageEndDate",
        "line_item_type": "LineItemType",
        "description": "LineItemDescription",
        "operation": "Operation",
        "instance_type": "InstanceType",
    },
]


_CUR_PREFIXES = ("lineitem/", "product/", "pricing/", "reservation/", "savingsplan/", "bill/", "identity/")


def detect_column_mapping(df: pd.DataFrame) -> Dict[str, str]:
    # 1. Exact variant match (fastest path)
    for variant in REQUIRED_COLUMNS_VARIANTS:
        if all(col in df.columns for col in [variant["service"], variant["cost"]]):
            logger.info(f"Matched column variant with service={variant['service']}")
            return variant

    # 2. Fuzzy match — index columns both by full lowercase name AND by
    #    the part after stripping common AWS CUR section prefixes
    col_lower: Dict[str, str] = {}
    for col in df.columns:
        lower = col.lower().replace(" ", "").replace("_", "").replace("-", "")
        col_lower[lower] = col
        # Strip AWS CUR prefix (lineItem/ProductCode → productcode)
        for prefix in _CUR_PREFIXES:
            if lower.startswith(prefix):
                col_lower[lower[len(prefix):]] = col
                break

    logger.info(f"Fuzzy matching against columns: {list(col_lower.keys())[:20]}")

    field_hints = {
        "service":      ["productcode", "servicename", "service", "product"],
        "cost":         ["unblendedcost", "blendedcost", "cost", "amount", "totalcost", "lineitemunblendedcost"],
        "usage_amount": ["usageamount", "usagequantity", "quantity", "amount"],
        "usage_type":   ["usagetype", "type"],
        "resource_id":  ["resourceid", "instanceid", "resource"],
        "region":       ["region", "availabilityzone", "location"],
        "start_date":   ["usagestartdate", "startdate", "date", "usagedate"],
        "end_date":     ["usageenddate", "enddate"],
        "line_item_type": ["lineitemtype", "itemtype", "linetype"],
        "description":  ["lineitemdescription", "description"],
        "operation":    ["operation"],
        "instance_type": ["instancetype", "machinetype"],
    }

    mapping: Dict[str, str] = {}
    for field, hints in field_hints.items():
        for hint in hints:
            if hint in col_lower:
                mapping[field] = col_lower[hint]
                break

    logger.info(f"Detected mapping: { {k: v for k, v in mapping.items()} }")
    return mapping


def parse_billing_file(file_content: bytes, filename: str) -> pd.DataFrame:
    try:
        if filename.endswith(".csv"):
            df = pd.read_csv(io.BytesIO(file_content), low_memory=False)
        elif filename.endswith((".xlsx", ".xls")):
            df = pd.read_excel(io.BytesIO(file_content))
        elif filename.endswith(".json"):
            data = json.loads(file_content)
            if isinstance(data, list):
                df = pd.DataFrame(data)
            else:
                df = pd.DataFrame([data])
        else:
            df = pd.read_csv(io.BytesIO(file_content), low_memory=False)

        df.columns = [str(c).strip() for c in df.columns]
        return df
    except Exception as e:
        logger.error(f"Error parsing file {filename}: {e}")
        raise ValueError(f"Could not parse file: {e}")


def normalize_dataframe(df: pd.DataFrame, col_map: Dict[str, str]) -> pd.DataFrame:
    # Case-insensitive lookup so any capitalisation of the column name works
    ci_lookup: Dict[str, str] = {c.lower(): c for c in df.columns}

    def _col(field: str, default):
        """Return a Series for field, falling back to a constant Series on miss."""
        name = col_map.get(field, "")
        if name:
            if name in df.columns:
                return df[name]
            actual = ci_lookup.get(name.lower())
            if actual:
                return df[actual]
        return pd.Series([default] * len(df), index=df.index)

    normalized = pd.DataFrame()
    normalized["service"]        = _col("service", "Unknown").fillna("Unknown")
    normalized["cost"]           = pd.to_numeric(_col("cost", 0),          errors="coerce").fillna(0)
    normalized["usage_amount"]   = pd.to_numeric(_col("usage_amount", 0),  errors="coerce").fillna(0)
    normalized["usage_type"]     = _col("usage_type",   "").fillna("")
    normalized["resource_id"]    = _col("resource_id",  "").fillna("")
    normalized["region"]         = _col("region", "us-east-1").fillna("us-east-1")
    normalized["description"]    = _col("description",  "").fillna("")
    normalized["operation"]      = _col("operation",    "").fillna("")
    normalized["line_item_type"] = _col("line_item_type", "Usage").fillna("Usage")
    normalized["instance_type"]  = _col("instance_type",  "").fillna("")
    normalized["start_date"]     = pd.to_datetime(_col("start_date", pd.NaT), errors="coerce")
    normalized["end_date"]       = pd.to_datetime(_col("end_date",   pd.NaT), errors="coerce")

    # Extract resourceTags columns → tag_<stripped name> (aligned by index)
    for c in df.columns:
        lower = c.lower()
        if "resourcetags" in lower:
            stripped = (
                lower.replace("resourcetags/", "")
                     .replace("resourcetags", "")
                     .replace("user:", "")
                     .replace("aws:", "")
                     .replace("/", "")
                     .strip()
            )
            if not stripped:
                continue
            normalized["tag_" + stripped] = df[c].reindex(normalized.index)

    # Filter out taxes, credits, refunds for cost analysis
    normalized = normalized[~normalized["line_item_type"].isin(["Tax", "Credit", "Refund"])]
    normalized = normalized[normalized["cost"] >= 0]

    return normalized


def extract_billing_period(df: pd.DataFrame) -> Tuple[str, str]:
    if "start_date" in df.columns and df["start_date"].notna().any():
        start = df["start_date"].min()
        end = df["end_date"].max() if "end_date" in df.columns and df["end_date"].notna().any() else df["start_date"].max()
        return (
            start.strftime("%Y-%m-%d") if pd.notna(start) else "Unknown",
            end.strftime("%Y-%m-%d") if pd.notna(end) else "Unknown",
        )
    return "Unknown", "Unknown"


def process_billing_file(file_content: bytes, filename: str) -> Dict[str, Any]:
    df = parse_billing_file(file_content, filename)
    col_map = detect_column_mapping(df)

    if not col_map or "service" not in col_map:
        raise ValueError(
            "Could not detect required columns. Please upload an AWS Cost & Usage Report CSV."
        )

    normalized = normalize_dataframe(df, col_map)
    period_start, period_end = extract_billing_period(normalized)

    return {
        "dataframe": normalized,
        "period_start": period_start,
        "period_end": period_end,
        "row_count": len(normalized),
    }
