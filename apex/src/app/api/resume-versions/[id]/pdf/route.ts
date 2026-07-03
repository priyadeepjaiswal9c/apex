import { prisma } from "@/lib/db";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const version = await prisma.resumeVersion.findUnique({
    where: { id },
    select: { pdf: true, label: true },
  });
  if (!version?.pdf) return Response.json({ error: "Not found" }, { status: 404 });

  const download = new URL(request.url).searchParams.get("download") === "1";
  const filename = `${version.label.replace(/[^\w.-]+/g, "_") || "resume"}.pdf`;
  return new Response(Buffer.from(version.pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
    },
  });
}
