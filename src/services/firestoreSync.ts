import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { PlayHistoryEntry } from '../types/play';
import { QuizAttemptRecord, TkaQuizPack } from '../types/quiz';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  return cleaned || `id-${Date.now()}`;
}

export async function fetchQuizzesFromCloud(
  uid: string | null,
  includeAllForAdmin = false
): Promise<TkaQuizPack[]> {
  const path = 'quizzes';
  try {
    const snaps = [];

    if (includeAllForAdmin) {
      snaps.push(await getDocs(query(collection(db, path), limit(100))));
    } else {
      const publishedQuery = query(
        collection(db, path),
        where('isPublished', '==', true),
        limit(50)
      );
      snaps.push(await getDocs(publishedQuery));

      if (uid) {
        const ownedQuery = query(
          collection(db, path),
          where('ownerId', '==', uid),
          limit(50)
        );
        snaps.push(await getDocs(ownedQuery));
      }
    }

    const byId = new Map<string, TkaQuizPack>();
    for (const snap of snaps) {
      snap.forEach((docSnap) => {
        const data = docSnap.data() as Record<string, unknown>;
        if (!data || typeof data.title !== 'string' || !Array.isArray(data.questions)) return;
        const createdAtStr =
          typeof data.createdAt === 'object' && data.createdAt !== null && 'toDate' in data.createdAt
            ? (data.createdAt as { toDate: () => Date }).toDate().toISOString()
            : typeof data.createdAt === 'string'
              ? data.createdAt
              : new Date().toISOString();
        const updatedAtStr =
          typeof data.updatedAt === 'object' && data.updatedAt !== null && 'toDate' in data.updatedAt
            ? (data.updatedAt as { toDate: () => Date }).toDate().toISOString()
            : typeof data.updatedAt === 'string'
              ? data.updatedAt
              : createdAtStr;

        byId.set(docSnap.id, {
          id: docSnap.id,
          code: String(data.code ?? ''),
          title: String(data.title),
          description: String(data.description ?? ''),
          assessmentType:
            data.assessmentType === 'formatif' ||
            data.assessmentType === 'sumatif' ||
            data.assessmentType === 'tka'
              ? data.assessmentType
              : 'formatif',
          sourceType: 'teacher_created',
          ownerId: typeof data.ownerId === 'string' ? data.ownerId : undefined,
          creatorName: String(data.creatorName ?? 'Guru'),
          jenjang: data.jenjang as TkaQuizPack['jenjang'],
          kelas: String(data.kelas ?? 'Kelas 5'),
          programKeahlian:
            typeof data.programKeahlian === 'string' ? data.programKeahlian : undefined,
          mataPelajaran: String(data.mataPelajaran ?? 'Umum'),
          materi: String(data.materi ?? 'Latihan'),
          durationMinutes: Number(data.durationMinutes ?? 15),
          isPublished: Boolean(data.isPublished),
          questions: data.questions as TkaQuizPack['questions'],
          createdAt: createdAtStr,
          updatedAt: updatedAtStr,
        });
      });
    }

    return Array.from(byId.values()).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveQuizToCloud(
  quiz: TkaQuizPack,
  ownerId: string,
  creatorName: string
): Promise<void> {
  const safeId = sanitizeId(quiz.id);
  const path = `quizzes/${safeId}`;
  const ref = doc(db, 'quizzes', safeId);

  const safeCode =
    quiz.code
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 16) || `QZ${Date.now().toString().slice(-4)}`;

  const basePayload = {
    code: safeCode,
    title: quiz.title.trim().slice(0, 180),
    description: quiz.description.trim().slice(0, 600),
    assessmentType: quiz.assessmentType ?? 'formatif',
    creatorName: creatorName.trim().slice(0, 120) || 'Guru',
    jenjang: quiz.jenjang,
    kelas: quiz.kelas.slice(0, 60),
    ...(quiz.programKeahlian ? { programKeahlian: quiz.programKeahlian.slice(0, 120) } : {}),
    mataPelajaran: quiz.mataPelajaran.slice(0, 100),
    materi: quiz.materi.slice(0, 180),
    durationMinutes: Math.max(5, Math.min(180, Math.round(quiz.durationMinutes || 15))),
    isPublished: Boolean(quiz.isPublished),
    questions: quiz.questions.slice(0, 60),
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        id: safeId,
        sourceType: 'teacher_created',
        ownerId,
        ...basePayload,
        createdAt: serverTimestamp(),
      });
    } else {
      const existingData = existingSnap.data() as Record<string, unknown>;
      await updateDoc(ref, {
        ...basePayload,
        creatorName:
          typeof existingData.creatorName === 'string' && existingData.creatorName.trim()
            ? existingData.creatorName
            : basePayload.creatorName,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleQuizPublishInCloud(
  quizId: string,
  nextPublished: boolean
): Promise<void> {
  const safeId = sanitizeId(quizId);
  const path = `quizzes/${safeId}`;
  try {
    await updateDoc(doc(db, 'quizzes', safeId), {
      isPublished: nextPublished,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteQuizFromCloud(quizId: string): Promise<void> {
  const safeId = sanitizeId(quizId);
  const path = `quizzes/${safeId}`;
  try {
    await deleteDoc(doc(db, 'quizzes', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchMyQuizAttempts(uid: string): Promise<QuizAttemptRecord[]> {
  const path = 'quizAttempts';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    const items: QuizAttemptRecord[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      items.push({
        id: docSnap.id,
        quizId: String(d.quizId ?? ''),
        quizCode: String(d.quizCode ?? ''),
        quizTitle: String(d.quizTitle ?? ''),
        assessmentType:
          d.assessmentType === 'formatif' ||
          d.assessmentType === 'sumatif' ||
          d.assessmentType === 'tka'
            ? d.assessmentType
            : 'tka',
        sourceType: d.sourceType === 'teacher_created' ? 'teacher_created' : 'official_tka',
        jenjang: d.jenjang as QuizAttemptRecord['jenjang'],
        kelas: String(d.kelas ?? 'Umum'),
        mataPelajaran: String(d.mataPelajaran ?? ''),
        materi: String(d.materi ?? ''),
        participantName: String(d.participantName ?? ''),
        score100: Number(d.score100 ?? 0),
        correctCount: Number(d.correctCount ?? 0),
        totalQuestions: Number(d.totalQuestions ?? 1),
        durationSpentSec: Number(d.durationSpentSec ?? 0),
        completedAt: String(d.completedAt ?? new Date().toISOString()),
        details: Array.isArray(d.details)
          ? (d.details as QuizAttemptRecord['details'])
          : [],
      });
    });
    return items.sort(
      (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveQuizAttemptToCloud(
  attempt: QuizAttemptRecord,
  ownerId: string
): Promise<void> {
  const safeId = sanitizeId(attempt.id);
  const path = `quizAttempts/${safeId}`;
  try {
    await setDoc(doc(db, 'quizAttempts', safeId), {
      id: safeId,
      ownerId,
      quizId: sanitizeId(attempt.quizId),
      quizCode: attempt.quizCode.slice(0, 16),
      quizTitle: attempt.quizTitle.slice(0, 180),
      assessmentType: attempt.assessmentType ?? 'tka',
      jenjang: attempt.jenjang,
      mataPelajaran: attempt.mataPelajaran.slice(0, 100),
      materi: attempt.materi.slice(0, 180),
      participantName: attempt.participantName.slice(0, 120) || 'Peserta',
      score100: Math.max(0, Math.min(100, Math.round(attempt.score100))),
      correctCount: Math.max(0, Math.min(200, Math.round(attempt.correctCount))),
      totalQuestions: Math.max(1, Math.min(200, Math.round(attempt.totalQuestions))),
      durationSpentSec: Math.max(0, Math.min(86400, Math.round(attempt.durationSpentSec))),
      completedAt: attempt.completedAt.slice(0, 40),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchMyPlayHistory(uid: string): Promise<PlayHistoryEntry[]> {
  const path = 'playHistory';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    const entries: PlayHistoryEntry[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      entries.push({
        id: docSnap.id,
        gameId: String(d.gameId ?? ''),
        gameTitle: String(d.gameTitle ?? ''),
        gameType: d.gameType as PlayHistoryEntry['gameType'],
        sourceType: d.sourceType === 'creator' ? 'creator' : 'official',
        score: Number(d.score ?? 0),
        maxScore: Number(d.maxScore ?? 0),
        accuracy: Number(d.accuracy ?? 0),
        durationSpentSec: Number(d.durationSpentSec ?? 0),
        summaryText: String(d.summaryText ?? ''),
        completedAt: String(d.completedAt ?? new Date().toISOString()),
      });
    });
    return entries.sort(
      (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function savePlayHistoryToCloud(
  entry: PlayHistoryEntry,
  ownerId: string
): Promise<void> {
  const safeId = sanitizeId(entry.id);
  const path = `playHistory/${safeId}`;
  try {
    await setDoc(doc(db, 'playHistory', safeId), {
      id: safeId,
      ownerId,
      gameId: sanitizeId(entry.gameId),
      gameTitle: entry.gameTitle.slice(0, 160),
      gameType: entry.gameType,
      sourceType: entry.sourceType,
      score: Math.max(0, entry.score),
      maxScore: Math.max(0, entry.maxScore),
      accuracy: Math.max(0, Math.min(100, Math.round(entry.accuracy))),
      durationSpentSec: Math.max(0, Math.min(86400, Math.round(entry.durationSpentSec))),
      summaryText: entry.summaryText.slice(0, 300),
      completedAt: entry.completedAt.slice(0, 40),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
