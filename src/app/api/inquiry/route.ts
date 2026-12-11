import { NextResponse } from "next/server";

interface InquiryPayload {
  venueName?: string;
  city?: string;
  email?: string;
  shootType?: string;
  notes?: string;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as InquiryPayload;
    const venueName = (body.venueName ?? "").trim();
    const email = (body.email ?? "").trim();

    if (!venueName || !email || !email.includes("@")) {
      return NextResponse.json(
        { error: "Please provide a valid venue name and work email." },
        { status: 400 }
      );
    }

    const referenceId = `KDR-${Date.now().toString(36).toUpperCase()}`;

    return NextResponse.json(
      {
        ok: true,
        referenceId,
        receivedAt: new Date().toISOString(),
        venueName,
        shootType: body.shootType ?? "Culinary Stills & Menu Archive",
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }
}
