import { NextRequest, NextResponse } from "next/server";
import { listMinimaxVoices } from "@/lib/69labs";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = req.nextUrl;
    const voices = await listMinimaxVoices({
      page: Number(searchParams.get("page") ?? 0),
      page_size: Number(searchParams.get("page_size") ?? 30),
      search: searchParams.get("search") ?? undefined,
      language: searchParams.get("language") ?? undefined,
      gender: searchParams.get("gender") ?? undefined,
    });
    return NextResponse.json(voices);
  } catch (err) {
    const e = err as Error & { status?: number; code?: string };
    return NextResponse.json(
      { error: e.message, code: e.code ?? "INTERNAL_ERROR" },
      { status: e.status ?? 500 }
    );
  }
}
