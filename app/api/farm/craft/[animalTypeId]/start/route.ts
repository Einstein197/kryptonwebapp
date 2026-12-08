import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { startProductCraft } from "@/lib/farm/actions";

export const POST = withAuth<{ params: Promise<{ animalTypeId: string }> }>(async (_request, { userId, params }) => {
  const { animalTypeId } = await params;
  const result = await startProductCraft(userId, animalTypeId);
  return NextResponse.json(result);
});
