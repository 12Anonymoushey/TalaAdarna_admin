import {
  collection,
  addDoc,
  doc,
  getDocs,
  increment,
  runTransaction,
  serverTimestamp,
  limit,
  orderBy,
  query,
} from "firebase/firestore";

import { auth, db } from "./firebase";
import { recordUsage } from "./usage";

export const COLLECTIONS = {
  words: "words",
  quizzes: "quizzes",
  announcements: "announcements",
  chapters: "chapters",
  materials: "materials",
  admin_logs: "admin_logs",
  progress: "progress_records",
};

const SYNC_META_REF = doc(db, "app_meta", "sync_state");

function makeNumericId() {
  return Date.now() * 1000 + Math.floor(Math.random() * 1000);
}

function trimmedText(value) {
  return typeof value === "string" ? value.trim() : "";
}

async function mutateDocument({
  collectionName,
  documentId,
  data,
  summary,
  create = false,
  includeCreatedAt = true,
}) {
  const documentRef = doc(db, collectionName, String(documentId));

  await runTransaction(db, async (transaction) => {
    transaction.set(
      documentRef,
      {
        ...data,
        updated_at: serverTimestamp(),
        is_deleted: false,
        ...(create && includeCreatedAt ? { created_at: serverTimestamp() } : {}),
      },
      { merge: true },
    );
    transaction.set(
      SYNC_META_REF,
      {
        version: increment(1),
        updated_at: serverTimestamp(),
        summary,
      },
      { merge: true },
    );
  });
  recordUsage("writes", 2);
}

async function softDeleteDocument({ collectionName, documentId, summary }) {
  const documentRef = doc(db, collectionName, String(documentId));

  await runTransaction(db, async (transaction) => {
    transaction.set(
      documentRef,
      {
        is_deleted: true,
        updated_at: serverTimestamp(),
      },
      { merge: true },
    );
    transaction.set(
      SYNC_META_REF,
      {
        version: increment(1),
        updated_at: serverTimestamp(),
        summary,
      },
      { merge: true },
    );
  });
  recordUsage("writes", 2);
}

export async function listDocuments(collectionName) {
  const snapshot = await getDocs(collection(db, collectionName));
  recordUsage("reads", snapshot.docs.length);
  return snapshot.docs
    .map((documentSnapshot) => ({
      firestore_id: documentSnapshot.id,
      ...documentSnapshot.data(),
    }))
    .filter((item) => item.is_deleted !== true);
}

export async function listAdminLogs() {
  const snapshot = await getDocs(
    query(
      collection(db, COLLECTIONS.admin_logs),
      orderBy("created_at", "desc"),
      limit(100),
    ),
  );
  recordUsage("reads", snapshot.docs.length);
  return snapshot.docs.map((documentSnapshot) => ({
    firestore_id: documentSnapshot.id,
    ...documentSnapshot.data(),
  }));
}

export async function listProgressRecords() {
  const snapshot = await getDocs(collection(db, COLLECTIONS.progress));
  recordUsage("reads", snapshot.docs.length);
  return snapshot.docs
    .map((documentSnapshot) => ({
      firestore_id: documentSnapshot.id,
      ...documentSnapshot.data(),
    }))
    .filter((record) => record.is_deleted !== true)
    .sort(
      (a, b) =>
        progressDate(b.completed_at || b.started_at) -
        progressDate(a.completed_at || a.started_at),
    );
}

function progressDate(value) {
  if (!value) return 0;
  const date = value.toDate ? value.toDate() : new Date(value);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}

export async function deleteProgressRecord(documentId) {
  const recordRef = doc(db, COLLECTIONS.progress, String(documentId));
  const deleted = await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(recordRef);
    if (!snapshot.exists() || snapshot.data()?.is_deleted === true) {
      return false;
    }
    transaction.update(recordRef, {
      is_deleted: true,
      updated_at: serverTimestamp(),
    });
    return true;
  });
  if (deleted) recordUsage("writes");
}

export async function createAdminLog({ action, entity, details }) {
  await addDoc(collection(db, COLLECTIONS.admin_logs), {
    actor_email: auth.currentUser?.email || "unknown",
    action,
    entity,
    details,
    created_at: serverTimestamp(),
  });
  recordUsage("writes");
}

export async function createWord(values) {
  const id = makeNumericId();
  await mutateDocument({
    collectionName: COLLECTIONS.words,
    documentId: id,
    create: true,
    includeCreatedAt: false,
    summary: "1 bagong salita",
    data: {
      id,
      term: trimmedText(values.term),
      definition: trimmedText(values.definition),
      kabanata: values.kabanata === "" ? null : Number(values.kabanata),
      part_of_speech: trimmedText(values.part_of_speech),
      synonyms: trimmedText(values.synonyms),
      antonyms: trimmedText(values.antonyms),
      sample_sentence: trimmedText(values.sample_sentence),
      image_path: trimmedText(values.image_path),
      image_url: trimmedText(values.image_url),
      audio_url: trimmedText(values.audio_url) || null,
      is_saved: values.is_saved ? 1 : 0,
    },
  });
}

export async function createWordsBatch(valuesList) {
  const rows = valuesList.map((values) => ({
    id: makeNumericId(),
    values,
  }));

  await runTransaction(db, async (transaction) => {
    for (const { id, values } of rows) {
      transaction.set(
        doc(db, COLLECTIONS.words, String(id)),
        {
          id,
          term: trimmedText(values.term),
          definition: trimmedText(values.definition),
          kabanata:
            values.kabanata === "" ? null : Number(values.kabanata),
          part_of_speech: trimmedText(values.part_of_speech),
          synonyms: trimmedText(values.synonyms),
          antonyms: trimmedText(values.antonyms),
          sample_sentence: trimmedText(values.sample_sentence),
          image_path: trimmedText(values.image_path),
          image_url: trimmedText(values.image_url),
          audio_url: trimmedText(values.audio_url) || null,
          is_saved: values.is_saved ? 1 : 0,
          updated_at: serverTimestamp(),
          is_deleted: false,
        },
        { merge: true },
      );
    }
    transaction.set(
      SYNC_META_REF,
      {
        version: increment(rows.length),
        updated_at: serverTimestamp(),
        summary:
          rows.length === 1
            ? "1 bagong salita"
            : `${rows.length} bagong salita`,
      },
      { merge: true },
    );
  });
  recordUsage("writes", rows.length + 1);
}

export async function updateWord(documentId, values) {
  await mutateDocument({
    collectionName: COLLECTIONS.words,
    documentId,
    summary: "Na-update ang salita",
    data: {
      id: Number(values.id),
      term: trimmedText(values.term),
      definition: trimmedText(values.definition),
      kabanata: values.kabanata === "" ? null : Number(values.kabanata),
      part_of_speech: trimmedText(values.part_of_speech),
      synonyms: trimmedText(values.synonyms),
      antonyms: trimmedText(values.antonyms),
      sample_sentence: trimmedText(values.sample_sentence),
      image_path: trimmedText(values.image_path),
      image_url: trimmedText(values.image_url),
      audio_url: trimmedText(values.audio_url) || null,
      is_saved: values.is_saved ? 1 : 0,
    },
  });
}

export async function deleteWord(documentId) {
  await softDeleteDocument({
    collectionName: COLLECTIONS.words,
    documentId,
    summary: "Nabura ang salita",
  });
}

export async function createQuiz(values) {
  const id = makeNumericId();
  await mutateDocument({
    collectionName: COLLECTIONS.quizzes,
    documentId: id,
    create: true,
    summary: "1 bagong pagsusulit",
    data: {
      id,
      name: values.name.trim(),
      mode: values.mode,
      source: values.source,
      instructions: (values.instructions || "").trim(),
      group_type: values.group_type === "individual" ? "individual" : "group",
      kabanata_number:
        values.kabanata_number === "" ? null : Number(values.kabanata_number),
      part_number: Number(values.part_number),
      questions: values.questions.trim(),
      is_locked: values.is_locked === true,
      quiz_origin: "admin",
    },
  });
}

export async function updateQuiz(documentId, values) {
  await mutateDocument({
    collectionName: COLLECTIONS.quizzes,
    documentId,
    summary: "Na-update ang pagsusulit",
    data: {
      id: Number(values.id),
      name: values.name.trim(),
      mode: values.mode,
      source: values.source,
      instructions: (values.instructions || "").trim(),
      group_type: values.group_type === "individual" ? "individual" : "group",
      kabanata_number:
        values.kabanata_number === "" ? null : Number(values.kabanata_number),
      part_number: Number(values.part_number),
      questions: values.questions.trim(),
      is_locked: values.is_locked === true,
      quiz_origin: "admin",
    },
  });
}

export async function deleteQuiz(documentId) {
  await softDeleteDocument({
    collectionName: COLLECTIONS.quizzes,
    documentId,
    summary: "Nabura ang pagsusulit",
  });
}

export async function createAnnouncement(values) {
  const id = makeNumericId();
  await mutateDocument({
    collectionName: COLLECTIONS.announcements,
    documentId: id,
    create: true,
    summary: "1 bagong anunsyo",
    data: {
      title: values.title.trim(),
      body: values.body.trim(),
      type: values.type,
    },
  });
}

export async function updateAnnouncement(documentId, values) {
  await mutateDocument({
    collectionName: COLLECTIONS.announcements,
    documentId,
    summary: "Na-update ang anunsyo",
    data: {
      title: values.title.trim(),
      body: values.body.trim(),
      type: values.type,
    },
  });
}

export async function deleteAnnouncement(documentId) {
  await softDeleteDocument({
    collectionName: COLLECTIONS.announcements,
    documentId,
    summary: "Nabura ang anunsyo",
  });
}

export async function createMaterial(values) {
  const id = makeNumericId();
  await mutateDocument({
    collectionName: COLLECTIONS.materials,
    documentId: id,
    create: true,
    summary: "1 bagong materyal",
    data: {
      id,
      title: values.title.trim(),
      description: values.description.trim(),
      file_url: values.file_url.trim(),
      file_name: values.file_name.trim(),
    },
  });
}

export async function updateMaterial(documentId, values) {
  await mutateDocument({
    collectionName: COLLECTIONS.materials,
    documentId,
    summary: "Na-update ang materyal",
    data: {
      id: Number(values.id),
      title: values.title.trim(),
      description: values.description.trim(),
      file_url: values.file_url.trim(),
      file_name: values.file_name.trim(),
    },
  });
}

export async function deleteMaterial(documentId) {
  await softDeleteDocument({
    collectionName: COLLECTIONS.materials,
    documentId,
    summary: "Nabura ang materyal",
  });
}

export async function updateChapter(documentId, values) {
  const number = Number(values.number);
  if (!Number.isInteger(number) || number < 2 || number > 45) {
    throw new Error("Aralin ay dapat mula 2 hanggang 45.");
  }
  const currentRef = doc(db, COLLECTIONS.chapters, String(documentId));
  const targetRef = doc(db, COLLECTIONS.chapters, String(number));
  await runTransaction(db, async (transaction) => {
    const targetSnapshot = await transaction.get(targetRef);
    if (
      targetSnapshot.exists() &&
      targetSnapshot.id !== String(documentId) &&
      targetSnapshot.data()?.is_deleted !== true
    ) {
      throw new Error("Mayroon nang Aralin sa numerong ito.");
    }
    transaction.set(
      targetRef,
      {
        number,
        title: values.title.trim(),
        description: values.description.trim(),
        image_url: values.image_url.trim(),
        updated_at: serverTimestamp(),
        is_deleted: false,
      },
      { merge: true },
    );
    if (targetRef.id !== currentRef.id) {
      transaction.set(
        currentRef,
        { is_deleted: true, updated_at: serverTimestamp() },
        { merge: true },
      );
    }
    transaction.set(
      SYNC_META_REF,
      {
        version: increment(1),
        updated_at: serverTimestamp(),
        summary: "Na-update ang aralin",
      },
      { merge: true },
    );
  });
  recordUsage("writes", 3);
}

export async function createChapter(values) {
  const number = Number(values.number);
  if (!Number.isInteger(number) || number < 2 || number > 45) {
    throw new Error("Aralin ay dapat mula 2 hanggang 45.");
  }
  const chapterRef = doc(db, COLLECTIONS.chapters, String(number));
  await runTransaction(db, async (transaction) => {
    const existingSnapshot = await transaction.get(chapterRef);
    if (
      existingSnapshot.exists() &&
      existingSnapshot.data()?.is_deleted !== true
    ) {
      throw new Error("Mayroon nang Aralin sa numerong ito.");
    }
    transaction.set(
      chapterRef,
      {
        number,
        title: values.title.trim(),
        description: values.description.trim(),
        image_url: values.image_url.trim(),
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
        is_deleted: false,
      },
      { merge: true },
    );
    transaction.set(
      SYNC_META_REF,
      {
        version: increment(1),
        updated_at: serverTimestamp(),
        summary: "1 bagong aralin",
      },
      { merge: true },
    );
  });
  recordUsage("writes", 2);
}

export async function deleteChapter(documentId) {
  await softDeleteDocument({
    collectionName: COLLECTIONS.chapters,
    documentId,
    summary: "Nabura ang aralin",
  });
}
