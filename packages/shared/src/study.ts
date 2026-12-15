/*
 * 공부방 규칙 (명세 11장). 화면과 서버가 같은 계산을 쓴다.
 * 서버는 "언제부터 공부 중인지(since)"와 "그 전까지 쌓인 시간(totalMs)"만 저장하고,
 * 지금까지 공부한 시간은 보는 쪽이 지금 시각으로 계산한다 (음악 재생 위치와 같은 방식).
 */
import { z } from 'zod';

export const ROOM_KINDS = ['lounge', 'study'] as const;
export type RoomKind = (typeof ROOM_KINDS)[number];

export const ROOM_KIND_LABEL: Record<RoomKind, string> = { lounge: '휴식방', study: '공부방' };

export const STUDY_SUBJECT_MAX = 20;
/** 다른 탭·창에 이만큼 가 있으면 자동으로 쉬는 중이 된다 */
export const STUDY_AWAY_LIMIT_MS = 5 * 60_000;

export type StudyStatus = 'studying' | 'resting';

/** 책상 하나 (참가자 한 명의 이 방 공부 기록) */
export type StudyEntry = {
  userId: string;
  status: StudyStatus;
  /** 지금 상태가 시작된 시각 (서버 시각 ms) */
  since: number;
  /** 지금 공부 중인 구간을 뺀, 이 방에서 이미 쌓인 공부 시간 */
  totalMs: number;
  /** 공부 중인 과목 ('' = 안 정함) */
  subject: string;
};

export const studyStartInput = z.object({
  subject: z.string().trim().max(STUDY_SUBJECT_MAX, `과목은 ${STUDY_SUBJECT_MAX}자까지예요`).optional().default(''),
});
export type StudyStartInput = z.input<typeof studyStartInput>;

/** 이 방에서 지금까지 공부한 시간 */
export function studiedMs(entry: StudyEntry, now: number): number {
  return entry.totalMs + (entry.status === 'studying' ? Math.max(0, now - entry.since) : 0);
}

/** 상태를 바꾼다. 같은 상태로 바꾸면(쉬는 중에 또 쉬기) 그대로. 공부 중에 다시 시작하면 과목만 바뀌고 시간은 이어진다 */
export function changeStudy(
  entry: StudyEntry | null,
  userId: string,
  status: StudyStatus,
  now: number,
  subject = '',
): StudyEntry {
  const current = entry ?? { userId, status: 'resting', since: now, totalMs: 0, subject: '' };
  if (status === 'resting' && current.status === 'resting') return current;
  return {
    userId,
    status,
    since: now,
    totalMs: studiedMs(current, now),
    subject: status === 'studying' ? subject : current.subject,
  };
}

/** 공부 중인 사람은 채팅을 보낼 수 없다 (쉬는 중·책상이 없는 사람은 된다) */
export function canChatInStudy(entry: StudyEntry | null | undefined): boolean {
  return entry?.status !== 'studying';
}

export type StudyRank = { userId: string; ms: number; rank: number };

/** 지금 방에 있는 사람끼리, 이 방에서 공부한 시간이 긴 순 (같은 초는 같은 등수) */
export function rankStudy(entries: StudyEntry[], memberIds: string[], now: number): StudyRank[] {
  const byUser = new Map(entries.map((e) => [e.userId, e]));
  const sorted = memberIds
    .map((userId) => {
      const entry = byUser.get(userId);
      return { userId, ms: entry ? studiedMs(entry, now) : 0 };
    })
    .sort((a, b) => b.ms - a.ms);
  const secOf = (ms: number) => Math.floor(ms / 1000);
  return sorted.map((r) => ({ ...r, rank: sorted.findIndex((e) => secOf(e.ms) === secOf(r.ms)) + 1 }));
}

/** 1:03:22 / 12:05 */
export function formatStudyTime(ms: number): string {
  const total = Math.floor(Math.max(0, ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const two = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}
