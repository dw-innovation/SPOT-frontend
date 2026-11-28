import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";

import { anonymizeUser } from "@/lib/anonymizeUser";
import { authOptions } from "@/lib/auth";
import { connectToDatabase } from "@/lib/db";
import { pruneAfterWrite } from "@/lib/diskLimit";
import { isSignal } from "@/lib/interface36";
import { readJsonObject } from "@/lib/requestBody";

// An undo and a hand edit of a search are feedback signals (decision P, SG-G7): the name of the
// signal and the time, nothing the user typed. Only the two known names are stored, so nothing else
// can be put into this store; it has the disk limit like the others.
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.name) {
    return NextResponse.json({ status: "error", message: "unauthenticated" }, { status: 401 });
  }
  const body = await readJsonObject(req);
  if (!body.ok) return body.response;
  if (!isSignal(body.data.name)) {
    return NextResponse.json({ status: "error", message: "unknownSignal" }, { status: 400 });
  }
  try {
    const db = await connectToDatabase();
    await db.collection("signals").insertOne({
      date: new Date(),
      userId: anonymizeUser(session),
      name: body.data.name,
    });
    pruneAfterWrite(db, "signals");
    return NextResponse.json({ status: "success" });
  } catch (error) {
    console.error("signal failed:", error);
    return NextResponse.json({ status: "error", message: "errorAddingData" }, { status: 500 });
  }
}
