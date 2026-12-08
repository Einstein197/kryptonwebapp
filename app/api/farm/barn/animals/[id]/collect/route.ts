import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { collectAnimal } from "@/lib/farm/actions";

export const POST = withAuth<{ params: Promise<{ id: string }> }>(async (request, { userId, params }) => {
  const { id } = await params;
  const animalId = Number(id);
  if (!Number.isInteger(animalId)) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const body = await request.json().catch(() => ({}));
  const result = await collectAnimal(userId, animalId, body.keep === true);
  return NextResponse.json(result);
});
