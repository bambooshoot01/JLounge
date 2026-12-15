import { describe, expect, it } from 'vitest';
import {
  canChatInStudy,
  changeStudy,
  formatStudyTime,
  rankStudy,
  studiedMs,
  studyStartInput,
  type StudyEntry,
} from './study.ts';

const MIN = 60_000;

describe('공부 시간 계산', () => {
  it('공부 중이면 시작한 뒤 흐른 시간이 더해지고, 쉬면 멈춘다', () => {
    const studying = changeStudy(null, 'a', 'studying', 0, '자료구조');
    expect(studiedMs(studying, 10 * MIN)).toBe(10 * MIN);

    const resting = changeStudy(studying, 'a', 'resting', 10 * MIN);
    expect(resting.totalMs).toBe(10 * MIN);
    expect(studiedMs(resting, 60 * MIN)).toBe(10 * MIN);

    const again = changeStudy(resting, 'a', 'studying', 60 * MIN, '영어');
    expect(studiedMs(again, 65 * MIN)).toBe(15 * MIN);
    expect(again.subject).toBe('영어');
  });

  it('쉬는 중에 또 쉬기를 눌러도 그대로, 공부 중에 과목을 바꾸면 시간은 이어진다', () => {
    const resting = changeStudy(null, 'a', 'resting', 0);
    expect(changeStudy(resting, 'a', 'resting', 5 * MIN)).toBe(resting);

    const studying = changeStudy(null, 'a', 'studying', 0, '수학');
    const switched = changeStudy(studying, 'a', 'studying', 3 * MIN, '물리');
    expect(studiedMs(switched, 4 * MIN)).toBe(4 * MIN);
    expect(switched.subject).toBe('물리');
  });

  it('시계가 거꾸로 가도 음수가 되지 않는다', () => {
    const studying = changeStudy(null, 'a', 'studying', 10_000);
    expect(studiedMs(studying, 5_000)).toBe(0);
  });
});

describe('공부방 채팅', () => {
  it('공부 중인 사람만 채팅을 못 보낸다', () => {
    expect(canChatInStudy(changeStudy(null, 'a', 'studying', 0))).toBe(false);
    expect(canChatInStudy(changeStudy(null, 'a', 'resting', 0))).toBe(true);
    expect(canChatInStudy(null)).toBe(true);
  });
});

describe('방 안 랭킹', () => {
  const entry = (userId: string, totalMs: number, status: StudyEntry['status'] = 'resting'): StudyEntry => ({
    userId,
    status,
    since: 0,
    totalMs,
    subject: '',
  });

  it('지금 방에 있는 사람만, 공부한 시간 긴 순으로, 같은 초는 같은 등수', () => {
    const entries = [
      entry('a', 30 * MIN),
      entry('b', 10 * MIN, 'studying'),
      entry('gone', 99 * MIN),
      entry('c', 30 * MIN + 400),
    ];
    const ranking = rankStudy(entries, ['a', 'b', 'c', 'new'], 25 * MIN);
    expect(ranking).toEqual([
      { userId: 'b', ms: 35 * MIN, rank: 1 },
      { userId: 'c', ms: 30 * MIN + 400, rank: 2 },
      { userId: 'a', ms: 30 * MIN, rank: 2 },
      { userId: 'new', ms: 0, rank: 4 },
    ]);
  });
});

describe('표시와 입력', () => {
  it('시간은 1시간이 넘으면 시:분:초', () => {
    expect(formatStudyTime(65_000)).toBe('1:05');
    expect(formatStudyTime(3_802_000)).toBe('1:03:22');
  });

  it('과목은 비워도 되고 20자까지', () => {
    expect(studyStartInput.parse({}).subject).toBe('');
    expect(studyStartInput.safeParse({ subject: '가'.repeat(21) }).success).toBe(false);
  });
});
