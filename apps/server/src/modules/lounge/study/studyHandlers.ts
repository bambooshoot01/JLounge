/*
 * 공부방 (명세 11장). 방 위에 얹는 기능이라 게임처럼 RoomExtension 으로 붙는다.
 * - 공부 시작·쉬기: 본인 것만, 공부방 참가자만 (서버가 확인)
 * - 공부 중인 사람의 채팅은 서버가 거절한다
 * - 나가거나 연결이 끊겨 정리되면 타이머를 멈추고, 방이 지워지면 기록도 지운다
 */
import { canChatInStudy, studyStartInput, type StudyEntry } from '@lounge/shared';
import { AppError } from '../../../shared/http/errors.ts';
import { validate } from '../../../shared/http/validate.ts';
import type { IoServer, IoSocket } from '../../../shared/realtime/socket.ts';
import { roomChannel } from '../rooms/channels.ts';
import type { RoomHandlers } from '../rooms/handlers.ts';
import type { RoomStore } from '../rooms/roomStore.ts';
import type { ChangeResult, StudyStore } from './studyStore.ts';

const fail = (code: string, message: string) => new AppError(code, message);

type Deps = {
  io: IoServer;
  study: StudyStore;
  rooms: RoomHandlers;
  roomStore: RoomStore;
  now?: () => number;
};

export function createStudyHandlers({ io, study, rooms, roomStore, now = Date.now }: Deps) {
  async function publish(roomId: string) {
    io.to(roomChannel(roomId)).emit('study:state', { roomId, entries: await study.entries(roomId) });
  }

  function check(result: ChangeResult): void {
    if (result === 'NOT_STUDY') throw fail('STUDY_NOT_STUDY_ROOM', '공부방에서만 할 수 있어요');
    if (result === 'NOT_MEMBER') throw fail('NOT_IN_ROOM', '방에 들어가 있지 않아요');
  }

  function register(socket: IoSocket) {
    const me = () => socket.data.user;

    socket.on('study:start', (input, ack) =>
      rooms.respond(socket, 'study:start', ack, async () => {
        const roomId = await rooms.requireRoom(socket);
        const { subject } = validate(studyStartInput, input ?? {});
        check(await study.change(roomId, me().userId, 'studying', now(), subject));
        await publish(roomId);
        return null;
      }),
    );

    socket.on('study:rest', (ack) =>
      rooms.respond(socket, 'study:rest', ack, async () => {
        const roomId = await rooms.requireRoom(socket);
        const result = await study.change(roomId, me().userId, 'resting', now());
        check(result);
        if (result !== 'SAME') await publish(roomId);
        return null;
      }),
    );
  }

  rooms.extend({
    async beforeChat(socket, roomId) {
      if ((await roomStore.kind(roomId)) !== 'study') return { consumed: false };
      if (!canChatInStudy(await study.entry(roomId, socket.data.user.userId))) {
        throw fail('STUDY_QUIET', '공부 중이에요. 쉬기를 누르면 채팅할 수 있어요');
      }
      return { consumed: false };
    },
    async afterLeave(roomId, userId, deleted) {
      if (deleted) {
        await study.clearRoom(roomId);
        return;
      }
      if (await study.stop(roomId, userId, now())) await publish(roomId);
    },
    async joinExtras(roomId): Promise<{ study: StudyEntry[] }> {
      return { study: await study.entries(roomId) };
    },
  });

  return { register };
}
