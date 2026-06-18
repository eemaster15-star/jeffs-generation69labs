import { NextRequest, NextResponse } from "next/server";
import { createTtsJob, type TtsGenerateRequest } from "@/lib/69labs";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as TtsGenerateRequest;
    const job = await createTtsJob(body);
    return NextResponse.json(job, { status: 201 });
  } catch (err) {
    const e = err as Error & { status?: number; code?: string };
    return NextResponse.json(
      { error: e.message, code: e.code ?? "INTERNAL_ERROR" },
      { status: e.status ?? 500 }
    );
  }
}
