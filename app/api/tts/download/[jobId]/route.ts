import { NextRequest, NextResponse } from "next/server";
import { downloadTtsAudio } from "@/lib/69labs";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ jobId: string }> }
) {
  try {
    const { jobId } = await params;
    const { buffer, contentType } = await downloadTtsAudio(jobId);
    return new NextResponse(buffer, {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${jobId}.mp3"`,
      },
    });
  } catch (err) {
    const e = err as Error & { status?: number; code?: string };
    return NextResponse.json(
      { error: e.message, code: e.code ?? "INTERNAL_ERROR" },
      { status: e.status ?? 500 }
    );
  }
}
