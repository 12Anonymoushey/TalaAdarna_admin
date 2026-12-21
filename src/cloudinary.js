import { recordUsage } from "./usage";

const CLOUDINARY_UPLOAD_BASE =
  "https://api.cloudinary.com/v1_1/dmgpybkzk";

async function uploadToCloudinary(file, resourceType, errorLabel) {
  if (!(file instanceof File)) {
    throw new Error("Pumili ng wastong file.");
  }

  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", "talaadarna");

  const response = await fetch(
    `${CLOUDINARY_UPLOAD_BASE}/${resourceType}/upload`,
    {
      method: "POST",
      body: formData,
    },
  );

  if (!response.ok) {
    const responseBody = await response.text();
    let cloudinaryMessage = "";
    try {
      cloudinaryMessage = JSON.parse(responseBody)?.error?.message || "";
    } catch {
      cloudinaryMessage = responseBody.trim();
    }
    throw new Error(
      `Hindi ma-upload ang ${errorLabel} (HTTP ${response.status})${
        cloudinaryMessage ? `: ${cloudinaryMessage}` : "."
      }`,
    );
  }

  const result = await response.json();
  if (!result.secure_url) {
    throw new Error("Walang secure URL na ibinalik ng Cloudinary.");
  }

  recordUsage("cloudinary");
  return result.secure_url;
}

export function uploadImage(file) {
  return uploadToCloudinary(file, "image", "larawan");
}

export function uploadAudio(file) {
  const mimeType = file?.type?.toLowerCase();
  const fileName = file?.name?.toLowerCase() || "";
  const isMp3 =
    ["audio/mpeg", "audio/mp3", "audio/x-mpeg-3"].includes(mimeType) ||
    fileName.endsWith(".mp3");
  if (!isMp3) {
    throw new Error("Pumili ng MP3 audio file.");
  }
  return uploadToCloudinary(file, "video", "audio");
}

export function uploadPdf(file) {
  const mimeType = file?.type?.toLowerCase();
  const fileName = file?.name?.toLowerCase() || "";
  if (mimeType !== "application/pdf" && !fileName.endsWith(".pdf")) {
    throw new Error("Pumili ng PDF file.");
  }
  return file.slice(0, 5).text().then((signature) => {
    if (signature !== "%PDF-") {
      throw new Error("Hindi wastong PDF file.");
    }
    return uploadToCloudinary(file, "raw", "PDF");
  });
}

