/*
 * 공부방 책상 상태 (Redis). 시간 계산 규칙은 @lounge/shared 의 study.ts 와 같다.
 * 한 사람의 상태 바꾸기는 Lua 로 "읽고 → 계산하고 → 쓰기"를 한 번에 한다
 * (같은 사람의 탭 두 개, 나가기와 쉬기가 서로 다른 서버에서 동시에 와도 시간이 두 번 더해지지 않게).
 *
 * 키 (docs/lounge-spec.md 부록 A)
 *   room:{id}:study   Hash   userId → {"userId","status","since","totalMs","subject"}
 */
import type { StudyEntry, StudyStatus } from '@lounge/shared';
import type { RedisConnections } from '../../../shared/redis.ts';

type Client = RedisConnections['client'];

export const studyKey = (roomId: string) => `room:${roomId}:study`;

// KEYS: room, members, study / ARGV: userId, 'studying'|'resting', now, subject
// 결과: 바뀐 책상 JSON / 'SAME'(쉬는 중에 또 쉬기) / 'NOT_STUDY' / 'NOT_MEMBER'
// 계산은 shared/study.ts 의 changeStudy 와 같다
const CHANGE = `
if redis.call('HGET', KEYS[1], 'kind') ~= 'study' then return 'NOT_STUDY' end
if not redis.call('ZSCORE', KEYS[2], ARGV[1]) then return 'NOT_MEMBER' end
local now = tonumber(ARGV[3])
local cur = redis.call('HGET', KEYS[3], ARGV[1])
local e
if cur then e = cjson.decode(cur) else e = {userId = ARGV[1], status = 'resting', since = now, totalMs = 0, subject = ''} end
if ARGV[2] == 'resting' and e.status == 'resting' then
  if not cur then redis.call('HSET', KEYS[3], ARGV[1], cjson.encode(e)) return cjson.encode(e) end
  return 'SAME'
end
if e.status == 'studying' then e.totalMs = e.totalMs + math.max(0, now - e.since) end
e.status = ARGV[2]
e.since = now
if ARGV[2] == 'studying' then e.subject = ARGV[4] end
local json = cjson.encode(e)
redis.call('HSET', KEYS[3], ARGV[1], json)
return json`;

// 나간 사람의 타이머 멈추기. KEYS: study / ARGV: userId, now. 결과: 1(멈춤) / 0(공부 중이 아니었음)
const STOP = `
local cur = redis.call('HGET', KEYS[1], ARGV[1])
if not cur then return 0 end
local e = cjson.decode(cur)
if e.status ~= 'studying' then return 0 end
local now = tonumber(ARGV[2])
e.totalMs = e.totalMs + math.max(0, now - e.since)
e.status = 'resting'
e.since = now
redis.call('HSET', KEYS[1], ARGV[1], cjson.encode(e))
return 1`;

export type ChangeResult = StudyEntry | 'SAME' | 'NOT_STUDY' | 'NOT_MEMBER';

export function createStudyStore(client: Client) {
  return {
    /** 방 전체 책상 (들어온 순서와 상관없이) */
    async entries(roomId: string): Promise<StudyEntry[]> {
      const all = await client.hGetAll(studyKey(roomId));
      return Object.values(all).map((json) => JSON.parse(json) as StudyEntry);
    },

    async entry(roomId: string, userId: string): Promise<StudyEntry | null> {
      const json = await client.hGet(studyKey(roomId), userId);
      return json ? (JSON.parse(json) as StudyEntry) : null;
    },

    async change(
      roomId: string,
      userId: string,
      status: StudyStatus,
      now: number,
      subject = '',
    ): Promise<ChangeResult> {
      const out = (await client.eval(CHANGE, {
        keys: [`room:${roomId}`, `room:${roomId}:members`, studyKey(roomId)],
        arguments: [userId, status, String(now), subject],
      })) as string;
      if (out === 'SAME' || out === 'NOT_STUDY' || out === 'NOT_MEMBER') return out;
      return JSON.parse(out) as StudyEntry;
    },

    /**
     * 나간 사람의 타이머를 멈춘다. 나가기 처리가 끝난 뒤라 참가자 확인 없이 (방이 남아 있을 때만).
     * 기록은 남겨 두어 다시 들어오면 이어서 쌓인다 (명세 11장)
     */
    async stop(roomId: string, userId: string, now: number): Promise<boolean> {
      const ok = await client.eval(STOP, { keys: [studyKey(roomId)], arguments: [userId, String(now)] });
      return ok === 1;
    },

    async clearRoom(roomId: string): Promise<void> {
      await client.del(studyKey(roomId));
    },
  };
}

export type StudyStore = ReturnType<typeof createStudyStore>;
