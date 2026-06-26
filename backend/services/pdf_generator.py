import io
import os
import logging
from datetime import datetime
from typing import List
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
from reportlab.lib.pagesizes import A4, letter
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch, cm
from reportlab.lib import colors
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    Image,
    HRFlowable,
    PageBreak,
    KeepTogether,
)
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from models.schemas import AnalysisResult

logger = logging.getLogger(__name__)

# Color palette
PRIMARY_COLOR = colors.HexColor("#1a56db")
SECONDARY_COLOR = colors.HexColor("#0e9f6e")
DANGER_COLOR = colors.HexColor("#e02424")
WARNING_COLOR = colors.HexColor("#ff8c00")
LIGHT_BG = colors.HexColor("#f3f4f6")
DARK_TEXT = colors.HexColor("#111827")
GRAY_TEXT = colors.HexColor("#6b7280")

CHART_COLORS = ["#1a56db", "#0e9f6e", "#ff8c00", "#e02424", "#7c3aed", "#0891b2", "#db2777", "#65a30d"]


def make_bar_chart(labels: List[str], values: List[float], title: str, color: str = "#1a56db") -> io.BytesIO:
    fig, ax = plt.subplots(figsize=(7, 3.5))
    fig.patch.set_facecolor("#ffffff")
    ax.set_facecolor("#f9fafb")

    x = range(len(labels))
    bars = ax.bar(x, values, color=color, alpha=0.85, width=0.6, edgecolor="white")

    for bar, val in zip(bars, values):
        ax.text(
            bar.get_x() + bar.get_width() / 2,
            bar.get_height() + max(values) * 0.01,
            f"${val:.0f}",
            ha="center", va="bottom", fontsize=8, color="#374151", fontweight="bold"
        )

    ax.set_xticks(x)
    ax.set_xticklabels([l[:18] + "..." if len(l) > 18 else l for l in labels], rotation=30, ha="right", fontsize=8)
    ax.set_ylabel("Cost (USD)", fontsize=9, color="#374151")
    ax.set_title(title, fontsize=11, fontweight="bold", color="#111827", pad=10)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.grid(axis="y", alpha=0.3, linestyle="--")
    plt.tight_layout()

    buf = io.BytesIO()
    plt.savefig(buf, format="png", dpi=150, bbox_inches="tight")
    plt.close()
    buf.seek(0)
    return buf


def make_pie_chart(labels: List[str], values: List[float], title: str) -> io.BytesIO:
    fig, ax = plt.subplots(figsize=(5.5, 4))
    fig.patch.set_facecolor("#ffffff")

    wedge_colors = CHART_COLORS[:len(labels)]
    wedges, texts, autotexts = ax.pie(
        values,
        labels=None,
        autopct="%1.1f%%",
        colors=wedge_colors,
        startangle=140,
        pctdistance=0.75,
        wedgeprops={"edgecolor": "white", "linewidth": 2},
    )

    for autotext in autotexts:
        autotext.set_fontsize(8)
        autotext.set_color("white")
        autotext.set_fontweight("bold")

    ax.set_title(title, fontsize=11, fontweight="bold", color="#111827", pad=10)
    legend_labels = [f"{l[:20]} (${v:.0f})" for l, v in zip(labels, values)]
    ax.legend(wedges, legend_labels, loc="lower center", bbox_to_anchor=(0.5, -0.25),
              ncol=2, fontsize=7, frameon=False)
    plt.tight_layout()

    buf = io.BytesIO()
    plt.savefig(buf, format="png", dpi=150, bbox_inches="tight")
    plt.close()
    buf.seek(0)
    return buf


def get_styles():
    styles = getSampleStyleSheet()
    custom = {
        "title": ParagraphStyle(
            "CustomTitle", fontSize=28, fontName="Helvetica-Bold",
            textColor=colors.white, alignment=TA_LEFT, spaceAfter=6,
        ),
        "subtitle": ParagraphStyle(
            "CustomSubtitle", fontSize=13, fontName="Helvetica",
            textColor=colors.HexColor("#bfdbfe"), alignment=TA_LEFT, spaceAfter=0,
        ),
        "h1": ParagraphStyle(
            "H1", fontSize=16, fontName="Helvetica-Bold",
            textColor=PRIMARY_COLOR, spaceBefore=16, spaceAfter=8,
        ),
        "h2": ParagraphStyle(
            "H2", fontSize=13, fontName="Helvetica-Bold",
            textColor=DARK_TEXT, spaceBefore=12, spaceAfter=6,
        ),
        "body": ParagraphStyle(
            "Body", fontSize=10, fontName="Helvetica",
            textColor=DARK_TEXT, spaceAfter=4, leading=14,
        ),
        "small": ParagraphStyle(
            "Small", fontSize=8, fontName="Helvetica",
            textColor=GRAY_TEXT, spaceAfter=2,
        ),
        "metric_value": ParagraphStyle(
            "MetricValue", fontSize=22, fontName="Helvetica-Bold",
            textColor=DARK_TEXT, alignment=TA_CENTER,
        ),
        "metric_label": ParagraphStyle(
            "MetricLabel", fontSize=9, fontName="Helvetica",
            textColor=GRAY_TEXT, alignment=TA_CENTER,
        ),
        "green_text": ParagraphStyle(
            "GreenText", fontSize=11, fontName="Helvetica-Bold",
            textColor=SECONDARY_COLOR,
        ),
        "warning_text": ParagraphStyle(
            "WarningText", fontSize=10, fontName="Helvetica-Bold",
            textColor=WARNING_COLOR,
        ),
    }
    return custom


def generate_pdf_report(analysis: AnalysisResult) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=letter,
        rightMargin=0.75 * inch, leftMargin=0.75 * inch,
        topMargin=0.75 * inch, bottomMargin=0.75 * inch,
    )

    styles = get_styles()
    story = []

    # ─── COVER PAGE ────────────────────────────────────────────────
    cover_data = [[
        Paragraph("☁️ Cloud Cost Optimizer", styles["title"]),
    ]]
    cover_table = Table(cover_data, colWidths=[6.5 * inch])
    cover_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), PRIMARY_COLOR),
        ("TOPPADDING", (0, 0), (-1, -1), 40),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
        ("LEFTPADDING", (0, 0), (-1, -1), 30),
        ("RIGHTPADDING", (0, 0), (-1, -1), 30),
        ("ROUNDEDCORNERS", (0, 0), (-1, -1), [8, 8, 8, 8]),
    ]))
    story.append(cover_table)

    story.append(Spacer(1, 0.3 * inch))

    # Meta info
    meta = [
        ["Report Date:", datetime.now().strftime("%B %d, %Y")],
        ["Billing Period:", f"{analysis.summary.billing_period_start} → {analysis.summary.billing_period_end}"],
        ["Source File:", analysis.filename],
        ["Report ID:", analysis.report_id[:8].upper()],
    ]
    meta_table = Table(meta, colWidths=[1.8 * inch, 4.5 * inch])
    meta_table.setStyle(TableStyle([
        ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 10),
        ("TEXTCOLOR", (0, 0), (0, -1), PRIMARY_COLOR),
        ("TEXTCOLOR", (1, 0), (1, -1), DARK_TEXT),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
    ]))
    story.append(meta_table)
    story.append(HRFlowable(width="100%", thickness=1, color=colors.HexColor("#e5e7eb"), spaceAfter=20))

    # ─── KEY METRICS ────────────────────────────────────────────────
    story.append(Paragraph("Executive Summary", styles["h1"]))

    if analysis.ai_summary:
        story.append(Paragraph(analysis.ai_summary, styles["body"]))
        story.append(Spacer(1, 0.15 * inch))

    s = analysis.summary
    metrics_data = [[
        Paragraph(f"${s.total_cost:,.2f}", styles["metric_value"]),
        Paragraph(f"${s.potential_savings:,.2f}", styles["metric_value"]),
        Paragraph(f"{s.savings_percentage:.1f}%", styles["metric_value"]),
        Paragraph(f"{s.idle_resource_count}", styles["metric_value"]),
    ], [
        Paragraph("Total Monthly Cost", styles["metric_label"]),
        Paragraph("Potential Savings", styles["metric_label"]),
        Paragraph("Savings Opportunity", styles["metric_label"]),
        Paragraph("Idle Resources", styles["metric_label"]),
    ]]

    metrics_table = Table(metrics_data, colWidths=[1.6 * inch] * 4)
    metrics_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), LIGHT_BG),
        ("TOPPADDING", (0, 0), (-1, -1), 16),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 16),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("TEXTCOLOR", (1, 0), (1, 0), SECONDARY_COLOR),
        ("TEXTCOLOR", (2, 0), (2, 0), WARNING_COLOR),
        ("TEXTCOLOR", (3, 0), (3, 0), DANGER_COLOR),
        ("LINEAFTER", (0, 0), (2, -1), 1, colors.HexColor("#d1d5db")),
        ("ROUNDEDCORNERS", (0, 0), (-1, -1), [6, 6, 6, 6]),
    ]))
    story.append(metrics_table)
    story.append(Spacer(1, 0.2 * inch))

    # AI Insights
    if analysis.ai_insights:
        story.append(Paragraph("Key AI Insights", styles["h2"]))
        for insight in analysis.ai_insights:
            story.append(Paragraph(f"• {insight}", styles["body"]))
        story.append(Spacer(1, 0.15 * inch))

    # ─── SERVICE BREAKDOWN ─────────────────────────────────────────
    story.append(PageBreak())
    story.append(Paragraph("Cost Breakdown by Service", styles["h1"]))

    if analysis.top_services:
        labels = [s.display_name for s in analysis.top_services[:8]]
        values = [s.total_cost for s in analysis.top_services[:8]]

        bar_buf = make_bar_chart(labels, values, "Top Services by Monthly Cost", "#1a56db")
        story.append(Image(bar_buf, width=6.5 * inch, height=3.2 * inch))
        story.append(Spacer(1, 0.2 * inch))

        pie_buf = make_pie_chart(labels[:6], values[:6], "Cost Distribution")
        story.append(Image(pie_buf, width=5.5 * inch, height=3.8 * inch))
        story.append(Spacer(1, 0.2 * inch))

        # Service table
        table_data = [["Service", "Monthly Cost", "Usage", "Region", "% of Total"]]
        for svc in analysis.top_services:
            table_data.append([
                svc.display_name,
                f"${svc.total_cost:,.2f}",
                f"{svc.usage_amount:,.0f} {svc.unit}",
                svc.region,
                f"{svc.percentage:.1f}%",
            ])

        svc_table = Table(table_data, colWidths=[2.2 * inch, 1.2 * inch, 1.3 * inch, 1.0 * inch, 0.8 * inch])
        svc_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), PRIMARY_COLOR),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 9),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, LIGHT_BG]),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#e5e7eb")),
            ("TOPPADDING", (0, 0), (-1, -1), 7),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
            ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ]))
        story.append(svc_table)

    # ─── RECOMMENDATIONS ───────────────────────────────────────────
    story.append(PageBreak())
    story.append(Paragraph("Cost Optimization Recommendations", styles["h1"]))

    total_savings = sum(r.estimated_monthly_savings for r in analysis.recommendations)
    story.append(Paragraph(
        f"Implementing all recommendations below can save up to "
        f"<b>${total_savings:,.2f}/month (${total_savings * 12:,.2f}/year)</b>.",
        styles["body"]
    ))
    story.append(Spacer(1, 0.15 * inch))

    for i, rec in enumerate(analysis.recommendations, 1):
        confidence_color = {
            "high": "#0e9f6e", "medium": "#ff8c00", "low": "#6b7280"
        }.get(rec.confidence, "#6b7280")

        rec_data = [[
            Paragraph(f"{i}. {rec.title}", ParagraphStyle(
                "RecTitle", fontSize=11, fontName="Helvetica-Bold", textColor=DARK_TEXT
            )),
            Paragraph(
                f'<font color="{confidence_color}">● {rec.confidence.upper()} CONFIDENCE</font>',
                ParagraphStyle("Conf", fontSize=8, fontName="Helvetica-Bold", alignment=TA_RIGHT)
            ),
        ]]
        rec_header = Table(rec_data, colWidths=[4.5 * inch, 2.0 * inch])
        rec_header.setStyle(TableStyle([
            ("TOPPADDING", (0, 0), (-1, -1), 0),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
        ]))

        savings_data = [[
            Paragraph(f"${rec.current_monthly_cost:,.2f}/mo", ParagraphStyle(
                "Cost", fontSize=12, fontName="Helvetica-Bold", textColor=DANGER_COLOR, alignment=TA_CENTER
            )),
            Paragraph("→", ParagraphStyle("Arrow", fontSize=14, alignment=TA_CENTER, textColor=GRAY_TEXT)),
            Paragraph(f"Save ${rec.estimated_monthly_savings:,.2f}/mo", ParagraphStyle(
                "Save", fontSize=12, fontName="Helvetica-Bold", textColor=SECONDARY_COLOR, alignment=TA_CENTER
            )),
        ]]
        savings_table = Table(savings_data, colWidths=[2.1 * inch, 0.5 * inch, 2.1 * inch])

        steps_text = "<br/>".join(f"• {step}" for step in rec.action_steps[:4])

        block_data = [
            [rec_header],
            [Paragraph(rec.description, styles["body"])],
            [savings_table],
            [Paragraph(f"<b>Action Steps:</b><br/>{steps_text}", styles["small"])],
        ]
        if rec.ai_explanation:
            block_data.append([Paragraph(f"<i>AI Analysis: {rec.ai_explanation}</i>", styles["small"])])

        block_table = Table(block_data, colWidths=[6.5 * inch])
        block_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), colors.white),
            ("BOX", (0, 0), (-1, -1), 1, colors.HexColor("#e5e7eb")),
            ("TOPPADDING", (0, 0), (-1, -1), 8),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ("LEFTPADDING", (0, 0), (-1, -1), 12),
            ("RIGHTPADDING", (0, 0), (-1, -1), 12),
            ("LINEBELOW", (0, 0), (-1, 0), 1, colors.HexColor("#f3f4f6")),
            ("ROUNDEDCORNERS", (0, 0), (-1, -1), [6, 6, 6, 6]),
        ]))

        story.append(KeepTogether([block_table, Spacer(1, 0.15 * inch)]))

    # ─── IDLE RESOURCES ────────────────────────────────────────────
    if analysis.idle_resources:
        story.append(PageBreak())
        story.append(Paragraph("Idle & Underutilized Resources", styles["h1"]))
        story.append(Paragraph(
            "The following resources appear to be idle or underutilized and should be reviewed.",
            styles["body"]
        ))
        story.append(Spacer(1, 0.15 * inch))

        idle_data = [["Resource ID", "Service", "Type", "Region", "Monthly Cost", "Reason"]]
        for res in analysis.idle_resources:
            idle_data.append([
                res.resource_id[:20] + "..." if len(res.resource_id) > 20 else res.resource_id,
                res.service,
                res.resource_type,
                res.region,
                f"${res.monthly_cost:,.2f}",
                res.reason[:50] + "..." if len(res.reason) > 50 else res.reason,
            ])

        idle_table = Table(idle_data, colWidths=[1.2 * inch, 0.9 * inch, 1.1 * inch, 0.8 * inch, 0.9 * inch, 1.6 * inch])
        idle_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), DANGER_COLOR),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 8),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, LIGHT_BG]),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#e5e7eb")),
            ("TOPPADDING", (0, 0), (-1, -1), 6),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ]))
        story.append(idle_table)

    # ─── FOOTER ────────────────────────────────────────────────────
    story.append(Spacer(1, 0.4 * inch))
    story.append(HRFlowable(width="100%", thickness=0.5, color=colors.HexColor("#e5e7eb")))
    story.append(Spacer(1, 0.1 * inch))
    story.append(Paragraph(
        f"Generated by Cloud Cost Optimizer powered by Ollama AI • {datetime.now().strftime('%Y-%m-%d %H:%M')} UTC",
        ParagraphStyle("Footer", fontSize=8, textColor=GRAY_TEXT, alignment=TA_CENTER)
    ))

    doc.build(story)
    buf.seek(0)
    return buf.read()
