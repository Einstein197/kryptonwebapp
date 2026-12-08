import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { sellAnimal } from "@/lib/farm/actions";

export const POST = withAuth<{ params: Promise<{ id: string }> }>(async (_request, { userId, params }) => {
  const { id } = await params;
  const animalId = Number(id);
  if (!Number.isInteger(animalId)) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await sellAnimal(userId, animalId);
  return NextResponse.json(result);
});
