import { NextResponse } from "next/server";
import { listVoiceClones } from "@/lib/69labs";

export async function GET() {
  try {
    const clones = await listVoiceClones();
    return NextResponse.json(clones);
  } catch (err) {
    const e = err as Error & { status?: number; code?: string };
    return NextResponse.json(
      { error: e.message, code: e.code ?? "INTERNAL_ERROR" },
      { status: e.status ?? 500 }
    );
  }
}
