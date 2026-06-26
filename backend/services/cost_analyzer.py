import pandas as pd
import uuid
from typing import List, Dict, Any, Tuple
from models.schemas import (
    ServiceCost,
    IdleResource,
    Recommendation,
    RecommendationType,
    ConfidenceLevel,
    CostTrend,
    RegionCost,
    AnalysisSummary,
)
from services.billing_parser import SERVICE_DISPLAY_NAMES

IDLE_EC2_PATTERNS = [
    "RunInstances",
    "BoxUsage",
]

OVERSIZED_THRESHOLDS = {
    "xlarge": 100,
    "2xlarge": 200,
    "4xlarge": 400,
    "8xlarge": 800,
    "16xlarge": 1600,
}

RESERVED_INSTANCE_DISCOUNT = 0.40
SAVINGS_PLAN_DISCOUNT = 0.35
RIGHTSIZING_DISCOUNT = 0.30
STORAGE_OPTIMIZATION_DISCOUNT = 0.25


def get_display_name(service: str) -> str:
    return SERVICE_DISPLAY_NAMES.get(service, service)


def get_service_unit(service: str, usage_type: str) -> str:
    if service == "AmazonEC2":
        return "Hrs"
    elif service == "AmazonS3":
        return "GB-Mo"
    elif service == "AmazonRDS":
        return "Hrs"
    elif service == "AWSLambda":
        return "Invocations"
    elif service == "AmazonCloudFront":
        return "GB"
    return "Units"


def analyze_top_services(df: pd.DataFrame, total_cost: float) -> List[ServiceCost]:
    service_groups = df.groupby("service").agg(
        total_cost=("cost", "sum"),
        usage_amount=("usage_amount", "sum"),
        resource_count=("resource_id", "nunique"),
    ).reset_index()

    service_groups = service_groups[service_groups["total_cost"] > 0]
    service_groups = service_groups.sort_values("total_cost", ascending=False).head(10)

    result = []
    for _, row in service_groups.iterrows():
        service = row["service"]
        region_mode = df[df["service"] == service]["region"].mode()
        region = region_mode.iloc[0] if len(region_mode) > 0 else "us-east-1"
        usage_type_mode = df[df["service"] == service]["usage_type"].mode()
        usage_type = usage_type_mode.iloc[0] if len(usage_type_mode) > 0 else ""

        result.append(ServiceCost(
            service=service,
            display_name=get_display_name(service),
            total_cost=round(float(row["total_cost"]), 2),
            usage_amount=round(float(row["usage_amount"]), 2),
            unit=get_service_unit(service, usage_type),
            region=region,
            percentage=round((float(row["total_cost"]) / total_cost * 100) if total_cost > 0 else 0, 1),
            resource_count=int(row["resource_count"]),
        ))

    return result


def detect_idle_resources(df: pd.DataFrame) -> List[IdleResource]:
    idle = []

    # Detect idle EC2 instances (low usage, high cost)
    ec2_df = df[df["service"] == "AmazonEC2"].copy()
    if not ec2_df.empty:
        ec2_resources = ec2_df.groupby("resource_id").agg(
            total_cost=("cost", "sum"),
            usage_hours=("usage_amount", "sum"),
            instance_type=("instance_type", "first"),
            region=("region", "first"),
        ).reset_index()

        for _, row in ec2_resources.iterrows():
            resource_id = str(row["resource_id"])
            if not resource_id or resource_id == "nan":
                continue
            cost = float(row["total_cost"])
            hours = float(row["usage_hours"])
            # Instance is idle if it ran but has very low cost relative to hours (stopped but EBS attached)
            # or if it's a large instance with few hours
            instance_type = str(row["instance_type"])

            is_large = any(size in instance_type for size in ["xlarge", "2xlarge", "4xlarge", "8xlarge"])
            utilization_ratio = cost / (hours + 0.001)

            if cost > 50 and hours < 100:
                idle.append(IdleResource(
                    resource_id=resource_id,
                    service="AmazonEC2",
                    resource_type=f"EC2 Instance ({instance_type})",
                    region=str(row["region"]),
                    monthly_cost=round(cost, 2),
                    reason=f"Low utilization: only {int(hours)} hours active this period",
                    last_activity=None,
                ))
            elif is_large and cost > 200 and utilization_ratio < 0.5:
                idle.append(IdleResource(
                    resource_id=resource_id,
                    service="AmazonEC2",
                    resource_type=f"EC2 Instance ({instance_type})",
                    region=str(row["region"]),
                    monthly_cost=round(cost, 2),
                    reason=f"Oversized large instance with low cost-per-hour ratio",
                    last_activity=None,
                ))

    # Detect expensive RDS instances that could be idle
    rds_df = df[df["service"] == "AmazonRDS"].copy()
    if not rds_df.empty:
        rds_resources = rds_df.groupby("resource_id").agg(
            total_cost=("cost", "sum"),
            region=("region", "first"),
            instance_type=("instance_type", "first"),
        ).reset_index()

        for _, row in rds_resources.iterrows():
            resource_id = str(row["resource_id"])
            if not resource_id or resource_id == "nan":
                continue
            cost = float(row["total_cost"])
            instance_type = str(row["instance_type"])
            if cost > 100 and any(s in instance_type for s in ["xlarge", "2xlarge"]):
                idle.append(IdleResource(
                    resource_id=resource_id,
                    service="AmazonRDS",
                    resource_type=f"RDS Instance ({instance_type})",
                    region=str(row["region"]),
                    monthly_cost=round(cost, 2),
                    reason="Large RDS instance — consider Aurora Serverless for variable workloads",
                    last_activity=None,
                ))

    # Detect S3 buckets with high transfer costs
    s3_df = df[(df["service"] == "AmazonS3") & (df["usage_type"].str.contains("Transfer|DataTransfer", na=False))].copy()
    if not s3_df.empty:
        s3_transfer_cost = float(s3_df["cost"].sum())
        if s3_transfer_cost > 50:
            idle.append(IdleResource(
                resource_id="s3-transfer-costs",
                service="AmazonS3",
                resource_type="S3 Data Transfer",
                region="global",
                monthly_cost=round(s3_transfer_cost, 2),
                reason=f"High S3 data transfer costs (${s3_transfer_cost:.2f}) — consider CloudFront or S3 Transfer Acceleration",
                last_activity=None,
            ))

    return idle[:15]  # Return top 15 idle resources


def generate_recommendations(df: pd.DataFrame, top_services: List[ServiceCost], idle_resources: List[IdleResource]) -> List[Recommendation]:
    recommendations = []

    # 1. Reserved Instance recommendation for EC2
    ec2_service = next((s for s in top_services if s.service == "AmazonEC2"), None)
    if ec2_service and ec2_service.total_cost > 100:
        savings = ec2_service.total_cost * RESERVED_INSTANCE_DISCOUNT
        recommendations.append(Recommendation(
            id=str(uuid.uuid4()),
            type=RecommendationType.RESERVED_INSTANCE,
            service="AmazonEC2",
            current_monthly_cost=ec2_service.total_cost,
            estimated_monthly_savings=round(savings, 2),
            confidence=ConfidenceLevel.HIGH,
            title="Purchase EC2 Reserved Instances",
            description=f"Your EC2 spend is ${ec2_service.total_cost:.2f}/month. Switching to 1-year Reserved Instances can save up to 40%.",
            action_steps=[
                "Review your EC2 usage patterns in AWS Cost Explorer",
                "Identify instances with consistent 24/7 usage",
                "Purchase Standard Reserved Instances for a 1-year term",
                "Consider Convertible RIs for flexibility",
            ],
            risk_level="low",
        ))

    # 2. Savings Plan recommendation
    total_compute_cost = sum(
        s.total_cost for s in top_services
        if s.service in ["AmazonEC2", "AWSLambda", "AmazonECS", "AmazonEKS"]
    )
    if total_compute_cost > 200:
        savings = total_compute_cost * SAVINGS_PLAN_DISCOUNT
        recommendations.append(Recommendation(
            id=str(uuid.uuid4()),
            type=RecommendationType.SAVINGS_PLAN,
            service="Multiple",
            current_monthly_cost=total_compute_cost,
            estimated_monthly_savings=round(savings, 2),
            confidence=ConfidenceLevel.HIGH,
            title="Adopt AWS Compute Savings Plans",
            description=f"Your total compute spend is ${total_compute_cost:.2f}/month. Savings Plans offer up to 35% discount and apply automatically across EC2, Lambda, and Fargate.",
            action_steps=[
                "Analyze your compute usage in AWS Cost Explorer",
                "Choose between Compute Savings Plans (most flexible) or EC2 Instance Savings Plans",
                "Start with a 1-year, no-upfront commitment to reduce risk",
                "Monitor utilization using the Savings Plans Coverage report",
            ],
            risk_level="low",
        ))

    # 3. Terminate idle EC2 instances
    idle_ec2 = [r for r in idle_resources if r.service == "AmazonEC2"]
    if idle_ec2:
        total_idle_cost = sum(r.monthly_cost for r in idle_ec2)
        recommendations.append(Recommendation(
            id=str(uuid.uuid4()),
            type=RecommendationType.TERMINATE,
            service="AmazonEC2",
            current_monthly_cost=total_idle_cost,
            estimated_monthly_savings=round(total_idle_cost * 0.9, 2),
            confidence=ConfidenceLevel.MEDIUM,
            title=f"Terminate {len(idle_ec2)} Idle EC2 Instance(s)",
            description=f"Detected {len(idle_ec2)} underutilized EC2 instances costing ${total_idle_cost:.2f}/month.",
            action_steps=[
                "Review the list of flagged instances in the AWS Console",
                "Verify there are no active workloads by checking CloudWatch metrics",
                "Create AMI snapshots before terminating for rollback capability",
                "Terminate instances and delete associated EBS volumes",
            ],
            risk_level="medium",
        ))

    # 4. RDS right-sizing
    rds_service = next((s for s in top_services if s.service == "AmazonRDS"), None)
    if rds_service and rds_service.total_cost > 100:
        savings = rds_service.total_cost * RIGHTSIZING_DISCOUNT
        recommendations.append(Recommendation(
            id=str(uuid.uuid4()),
            type=RecommendationType.RIGHT_SIZE,
            service="AmazonRDS",
            current_monthly_cost=rds_service.total_cost,
            estimated_monthly_savings=round(savings, 2),
            confidence=ConfidenceLevel.MEDIUM,
            title="Right-size RDS Instances",
            description=f"RDS is costing ${rds_service.total_cost:.2f}/month. Consider Aurora Serverless v2 or smaller instance types for dev/test environments.",
            action_steps=[
                "Enable Enhanced Monitoring on RDS instances",
                "Review CPU and memory utilization over the last 30 days",
                "Downgrade dev/staging databases to t3.micro or t3.small",
                "Consider Aurora Serverless v2 for variable production workloads",
                "Use RDS Reserved Instances for stable production databases",
            ],
            risk_level="medium",
        ))

    # 5. S3 Storage optimization
    s3_service = next((s for s in top_services if s.service == "AmazonS3"), None)
    if s3_service and s3_service.total_cost > 50:
        savings = s3_service.total_cost * STORAGE_OPTIMIZATION_DISCOUNT
        recommendations.append(Recommendation(
            id=str(uuid.uuid4()),
            type=RecommendationType.STORAGE_OPTIMIZATION,
            service="AmazonS3",
            current_monthly_cost=s3_service.total_cost,
            estimated_monthly_savings=round(savings, 2),
            confidence=ConfidenceLevel.HIGH,
            title="Optimize S3 Storage Classes",
            description=f"S3 is costing ${s3_service.total_cost:.2f}/month. Enable S3 Intelligent-Tiering to automatically move infrequently accessed data to cheaper storage tiers.",
            action_steps=[
                "Enable S3 Intelligent-Tiering on buckets with mixed access patterns",
                "Set lifecycle policies to move data to S3-IA after 30 days",
                "Archive old data to S3 Glacier after 90 days",
                "Enable S3 Storage Lens for visibility into access patterns",
                "Review and delete incomplete multipart uploads",
            ],
            risk_level="low",
        ))

    # 6. CloudFront for transfer costs
    s3_transfer = next((r for r in idle_resources if r.service == "AmazonS3"), None)
    if s3_transfer:
        recommendations.append(Recommendation(
            id=str(uuid.uuid4()),
            type=RecommendationType.TRANSFER_OPTIMIZATION,
            service="AmazonS3",
            resource_id="s3-data-transfer",
            current_monthly_cost=s3_transfer.monthly_cost,
            estimated_monthly_savings=round(s3_transfer.monthly_cost * 0.60, 2),
            confidence=ConfidenceLevel.HIGH,
            title="Use CloudFront to Reduce S3 Transfer Costs",
            description=f"High S3 data transfer costs detected. Serving content through CloudFront can reduce costs by 60%+.",
            action_steps=[
                "Create a CloudFront distribution pointing to your S3 bucket",
                "Enable S3 Origin Access Control (OAC)",
                "Set appropriate cache-control headers on objects",
                "Use CloudFront functions for URL rewrites if needed",
            ],
            risk_level="low",
        ))

    # 7. Lambda optimization
    lambda_service = next((s for s in top_services if s.service == "AWSLambda"), None)
    if lambda_service and lambda_service.total_cost > 30:
        savings = lambda_service.total_cost * 0.20
        recommendations.append(Recommendation(
            id=str(uuid.uuid4()),
            type=RecommendationType.RIGHT_SIZE,
            service="AWSLambda",
            current_monthly_cost=lambda_service.total_cost,
            estimated_monthly_savings=round(savings, 2),
            confidence=ConfidenceLevel.MEDIUM,
            title="Optimize Lambda Memory Allocation",
            description=f"Lambda costs are ${lambda_service.total_cost:.2f}/month. Use AWS Lambda Power Tuning to find the optimal memory configuration.",
            action_steps=[
                "Deploy AWS Lambda Power Tuning (open-source tool)",
                "Run it against your most-invoked Lambda functions",
                "Reduce memory for CPU-light functions",
                "Enable Lambda Graviton2 (arm64) for 20% cost reduction",
                "Review and optimize function timeout values",
            ],
            risk_level="low",
        ))

    return recommendations


def build_cost_trends(df: pd.DataFrame) -> List[CostTrend]:
    if "start_date" not in df.columns or df["start_date"].isna().all():
        return []

    df_copy = df.copy()
    df_copy["date"] = pd.to_datetime(df_copy["start_date"]).dt.date

    top_services = df_copy.groupby("service")["cost"].sum().nlargest(5).index.tolist()
    df_filtered = df_copy[df_copy["service"].isin(top_services)]

    daily_service = df_filtered.groupby(["date", "service"])["cost"].sum().reset_index()
    daily_service["date"] = daily_service["date"].astype(str)

    trends = []
    for _, row in daily_service.iterrows():
        trends.append(CostTrend(
            date=str(row["date"]),
            cost=round(float(row["cost"]), 2),
            service=get_display_name(str(row["service"])),
        ))

    return trends


def build_region_costs(df: pd.DataFrame, total_cost: float) -> List[RegionCost]:
    region_groups = df.groupby("region")["cost"].sum().reset_index()
    region_groups = region_groups[region_groups["cost"] > 0].sort_values("cost", ascending=False)

    result = []
    for _, row in region_groups.iterrows():
        result.append(RegionCost(
            region=str(row["region"]),
            total_cost=round(float(row["cost"]), 2),
            percentage=round((float(row["cost"]) / total_cost * 100) if total_cost > 0 else 0, 1),
        ))

    return result


def run_full_analysis(df: pd.DataFrame, period_start: str, period_end: str) -> Dict:
    total_cost = float(df["cost"].sum())

    top_services = analyze_top_services(df, total_cost)
    idle_resources = detect_idle_resources(df)
    recommendations = generate_recommendations(df, top_services, idle_resources)
    cost_trends = build_cost_trends(df)
    region_costs = build_region_costs(df, total_cost)

    potential_savings = sum(r.estimated_monthly_savings for r in recommendations)
    savings_pct = (potential_savings / total_cost * 100) if total_cost > 0 else 0
    top_service_name = top_services[0].display_name if top_services else "N/A"

    summary = AnalysisSummary(
        total_cost=round(total_cost, 2),
        billing_period_start=period_start,
        billing_period_end=period_end,
        top_service=top_service_name,
        idle_resource_count=len(idle_resources),
        potential_savings=round(potential_savings, 2),
        savings_percentage=round(savings_pct, 1),
        total_resources=int(df["resource_id"].nunique()),
    )

    return {
        "summary": summary,
        "top_services": top_services,
        "idle_resources": idle_resources,
        "recommendations": recommendations,
        "cost_trends": cost_trends,
        "region_costs": region_costs,
    }
