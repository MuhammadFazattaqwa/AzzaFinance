import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getActor, postCommand, sameOrigin } from "@/lib/server/context";
import { DomainError } from "@/lib/domain/engine";
export async function POST(request: Request) {
  try {
    await sameOrigin();
    const actor = await getActor();
    if (!actor)
      return NextResponse.json(
        { error: "Sesi berakhir. Silakan masuk kembali." },
        { status: 401 },
      );
    if (Number(request.headers.get("content-length") ?? 0) > 100000)
      return NextResponse.json(
        { error: "Data terlalu besar." },
        { status: 413 },
      );
    const raw = await request.text();
    if (raw.length > 100000)
      return NextResponse.json(
        { error: "Data terlalu besar." },
        { status: 413 },
      );
    const result = await postCommand(actor, JSON.parse(raw));
    return NextResponse.json({
      sourceId: result.sourceId,
      duplicate: result.duplicate,
      revision: result.state.revision,
    });
  } catch (error) {
    const message =
      error instanceof ZodError
        ? error.issues
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join(" · ")
        : error instanceof Error
          ? error.message
          : "Gagal menyimpan data.";
    return NextResponse.json(
      { error: message },
      {
        status:
          error instanceof DomainError ||
          error instanceof ZodError ||
          error instanceof SyntaxError
            ? 422
            : 500,
      },
    );
  }
}
