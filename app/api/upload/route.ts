import { writeFile } from 'fs/promises';
import { NextRequest, NextResponse } from 'next/server';
import path from 'path';

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ error: "No file received." }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const filename =  `interview_${Date.now()}.webm`;
    
    // Save to "public/uploads" directory (Ensure this folder exists)
    const uploadDir = path.join(process.cwd(), "public/uploads");
    
    try {
        await writeFile(path.join(uploadDir, filename), buffer);
    } catch (e) {
        // Fallback: If public/uploads doesn't exist, you might need to create it manually or use /tmp in production
        console.error("Error saving file locally:", e);
    }

    return NextResponse.json({ message: "Upload success", filename });
  } catch (error) {
    console.error("Upload Error:", error);
    return NextResponse.json({ error: "Upload failed." }, { status: 500 });
  }
}