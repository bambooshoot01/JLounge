// 실제 Redis + Socket.IO 로 공부방을 확인한다 (TEST_REDIS_URL 이 있을 때만)
import type { RoomJoined, RoomSummary, StudyEntry } from '@lounge/shared';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createHarness } from '../testing.ts';

const url = process.env.TEST_REDIS_URL;
const h = createHarness(url ?? '');
const { run, connect, ok, errorCode, next } = h;

const settings = (kind: 'lounge' | 'study') => ({
  name: `${kind}방 ${run}`,
  isPublic: true,
  password: null,
  locked: false,
  maxMembers: 6,
  kind,
});

async function studyRoom() {
  const host = await connect('방장');
  const joined = await ok<RoomJoined>(host, 'room:create', settings('study'));
  const guest = await connect('손님');
  await ok(guest, 'room:join', { code: joined.room.code });
  return { host, guest, room: joined.room };
}

const deskOf = (entries: StudyEntry[], userId: string) => entries.find((e) => e.userId === userId);

describe.skipIf(!url)('공부방 (TEST_REDIS_URL 이 있을 때만)', () => {
  beforeAll(() => h.start());
  afterEach(() => h.cleanup());
  afterAll(() => h.stop());

  it('방 종류가 방 정보와 로비에 실린다', async () => {
    const { host, room } = await studyRoom();
    expect(room.kind).toBe('study');
    const lobby = await ok<RoomSummary[]>(host, 'lobby:watch');
    expect(lobby.find((r) => r.id === room.id)?.kind).toBe('study');
  });

  it('공부를 시작하면 모두에게 책상 상태가 가고, 쉬면 쌓인 시간이 남는다', async () => {
    const { host, guest, room } = await studyRoom();
    const started = next(
      guest,
      'study:state',
      ({ entries }) => deskOf(entries, host.user.userId)?.status === 'studying',
    );
    await ok(host, 'study:start', { subject: '자료구조' });
    const desk = deskOf((await started).entries, host.user.userId)!;
    expect(desk.subject).toBe('자료구조');

    await new Promise((r) => setTimeout(r, 30));
    const rested = next(guest, 'study:state', ({ entries }) => deskOf(entries, host.user.userId)?.status === 'resting');
    await ok(host, 'study:rest');
    expect(deskOf((await rested).entries, host.user.userId)!.totalMs).toBeGreaterThan(0);

    // 새로 들어온 사람도 책상 상태를 받는다
    const late = await connect('늦게');
    const joined = await ok<RoomJoined>(late, 'room:join', { code: room.code });
    expect(deskOf(joined.study, host.user.userId)?.status).toBe('resting');
  });

  it('공부 중에는 채팅을 못 보내고, 쉬면 보낼 수 있다 (명령어 아닌 채팅만)', async () => {
    const { host } = await studyRoom();
    await ok(host, 'study:start', {});
    expect(await errorCode(host, 'chat:send', { text: '안녕' })).toBe('STUDY_QUIET');
    await ok(host, 'study:rest');
    expect(await errorCode(host, 'chat:send', { text: '안녕' })).toBe('OK');
  });

  it('공부방에서는 게임·연습 상대를 쓸 수 없고, 휴식방에서는 공부 타이머를 쓸 수 없다', async () => {
    const { host } = await studyRoom();
    expect(await errorCode(host, 'game:select', { type: 'catchmind' })).toBe('GAME_STUDY_ROOM');
    expect(await errorCode(host, 'room:bot')).toBe('ROOM_STUDY');

    const lounge = await connect('휴식');
    await ok(lounge, 'room:create', settings('lounge'));
    expect(await errorCode(lounge, 'study:start', {})).toBe('STUDY_NOT_STUDY_ROOM');
  });

  it('나가면 그 사람 타이머가 멈추고, 다시 들어오면 기록이 이어진다', async () => {
    const { host, guest, room } = await studyRoom();
    await ok(guest, 'study:start', { subject: '영어' });
    const stopped = next(
      host,
      'study:state',
      ({ entries }) => deskOf(entries, guest.user.userId)?.status === 'resting',
    );
    await ok(guest, 'room:leave');
    const kept = deskOf((await stopped).entries, guest.user.userId)!;

    const back = await ok<RoomJoined>(guest, 'room:join', { code: room.code });
    expect(deskOf(back.study, guest.user.userId)?.totalMs).toBe(kept.totalMs);
  });
});
