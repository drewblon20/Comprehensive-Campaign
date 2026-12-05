import { TEMPLATE_HEADERS } from "@/lib/crm";

export function GET() {
  const sample = ["10001", "Jordan Example", "Columbus", "OH", "62", "$250,000-$499,999", "48500", "10000", "2009-05-01", "2026-06-15", "14", "6", "Alumni; Parent", "Yes", "No", "Interested in scholarships"];
  const csv = `${TEMPLATE_HEADERS.join(",")}\n${sample.map((v) => (/[,;]/.test(v) ? `"${v}"` : v)).join(",")}\n`;
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="cc-crm-import-template.csv"' } });
}
