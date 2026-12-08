import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { buyAnimal } from "@/lib/farm/actions";

export const POST = withAuth(async (request, { userId }) => {
  const body = await request.json().catch(() => ({}));
  const slotIndex = Number(body?.slotIndex);
  const animalTypeId = typeof body?.animalTypeId === "string" ? body.animalTypeId : null;

  if (!Number.isInteger(slotIndex) || slotIndex < 0 || !animalTypeId) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await buyAnimal(userId, slotIndex, animalTypeId);
  return NextResponse.json(result);
});
