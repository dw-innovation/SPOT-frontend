import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import shortUUID from "short-uuid";

import { authOptions } from "@/lib/auth";
import { connectToDatabase } from "@/lib/db";
import { readJsonObject } from "@/lib/requestBody";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);

  if (!session) {
    return NextResponse.json(
      {
        status: "error",
        message: "unauthenticated",
      },
      {
        status: 401,
      }
    );
  }

  // Generate a short UUID for the new session
  const id = shortUUID.generate();

  // Parse the request payload
  const body = await readJsonObject(req);
  if (!body.ok) return body.response;
  const payload = body.data;

  // Construct the data object to be inserted into the database
  const data = {
    id: id,
    settings: payload,
    date: new Date(),
  };

  try {
    // Connect to MongoDB and get the 'sessions' collection
    const db = await connectToDatabase();
    const collection = db.collection("sessions");

    // Insert the new session data into the database
    await collection.insertOne(data);

    // Return a success response along with the generated ID
    return NextResponse.json(
      {
        status: "success",
        message: "sessionSuccessfullySaved",
        id: id,
      },
      { status: 200 }
    );
  } catch (error: any) {
    // Handle any errors during the database operation
    return NextResponse.json(
      {
        status: "error",
        message: "errorAddingData",
        error: error.message,
      },
      { status: 500 }
    );
  }
}
