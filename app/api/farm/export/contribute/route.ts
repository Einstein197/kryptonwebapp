import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { contributeToExportOrder } from "@/lib/farm/actions";

export const POST = withAuth(async (request, { userId }) => {
  const body = await request.json().catch(() => ({}));
  const quality = body?.quality;
  const quantity = Number(body?.quantity);

  if (typeof quality !== "string" || !quality || !Number.isInteger(quantity) || quantity < 1) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const result = await contributeToExportOrder(userId, quality, quantity);
  return NextResponse.json(result);
});
