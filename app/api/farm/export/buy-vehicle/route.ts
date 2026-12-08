import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { buyVehicle } from "@/lib/farm/actions";

export const POST = withAuth(async (request, { userId }) => {
  const body = await request.json().catch(() => ({}));
  const vehicleId = body?.vehicleId;

  if (typeof vehicleId !== "string" || !vehicleId) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await buyVehicle(userId, vehicleId);
  return NextResponse.json(result);
});
