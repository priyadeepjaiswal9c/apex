import { getOrSeedProfile, profileData } from "@/lib/profile";
import { LatexCompileError, renderResumePdf } from "@/lib/resume";

/** Render the canonical (untailored) résumé as PDF. */
export async function GET() {
  try {
    const profile = await getOrSeedProfile();
    const { pdf } = await renderResumePdf(profileData(profile));
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'inline; filename="resume.pdf"',
      },
    });
  } catch (error) {
    if (error instanceof LatexCompileError) {
      console.error("profile PDF compile failed", error.log);
      return Response.json({ error: "Résumé PDF compilation failed" }, { status: 500 });
    }
    throw error;
  }
}
