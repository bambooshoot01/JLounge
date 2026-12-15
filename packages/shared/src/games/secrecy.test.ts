import { describe, expect, it } from 'vitest';
import {
  createGame,
  gameView,
  guessAnyGame,
  isKnownGame,
  isRoundLive,
  privateView,
  shownState,
  startAnyGame,
  tickAnyGame,
  withPlayers,
  type GameRandom,
} from './index.ts';
import { CATCHMIND_RULES } from './catchmind.ts';

// 방 전체에 보내는 화면(gameView)에는 정답이 절대 들어가면 안 된다. 다른 브라우저로 제시어가 새지 않게 하는 핵심 규칙
const random: GameRandom = { pickWord: () => '고양이' };

describe('캐치마인드 정답 숨기기', () => {
  const started = () => startAnyGame(createGame('catchmind', ['a', 'b', 'c']), 0, random).state;

  it('진행 중에는 모두에게 보내는 화면에 제시어가 없다', () => {
    const view = gameView(started(), 1_000);
    expect(JSON.stringify(view)).not.toContain('고양이');
    expect(view.answer).toBeNull();
    expect(view.drawerId).toBe('a');
  });

  it('제시어는 그리는 사람과 맞힌 사람에게만', () => {
    const s = started();
    expect(privateView(s, 'a')).toEqual({ word: '고양이' });
    expect(privateView(s, 'b')).toBeNull();
    const after = guessAnyGame(s, 'b', '고양이', 1_000);
    expect(after.result).toBe('correct');
    expect(privateView(after.state, 'b')).toEqual({ word: '고양이' });
    expect(privateView(after.state, 'c')).toBeNull();
    expect(JSON.stringify(gameView(after.state, 1_000))).not.toContain('고양이');
  });

  it('그리는 사람이 채팅으로 정답을 말하면 막는다', () => {
    expect(guessAnyGame(started(), 'a', '고양이', 1_000).result).toBe('blocked');
  });

  it('라운드가 끝나 공개할 때만 정답이 보인다', () => {
    const ended = tickAnyGame(started(), CATCHMIND_RULES.roundMs, random).state;
    expect(isRoundLive(ended)).toBe(false);
    expect(gameView(ended, CATCHMIND_RULES.roundMs).answer).toBe('고양이');
  });
});

describe('저장된 상태 확인', () => {
  it('지금 있는 게임만 알아본다 (예전 초성 퀴즈 상태는 무시)', () => {
    expect(isKnownGame(createGame('catchmind', ['a']))).toBe(true);
    expect(isKnownGame({ type: 'chosung' })).toBe(false);
    expect(isKnownGame(null)).toBe(false);
  });
});

describe('참가자', () => {
  it('대기 중에는 방에 있는 사람으로 바뀌고, 진행 중에 들어온 사람은 다음 판부터', () => {
    const waiting = createGame('catchmind', ['a']);
    expect(withPlayers(waiting, ['a', 'b']).players).toEqual(['a', 'b']);
    const playing = startAnyGame(createGame('catchmind', ['a', 'b']), 0, random).state;
    expect(withPlayers(playing, ['a', 'b', 'c']).players).toEqual(['a', 'b']);
  });

  it('결과 화면에서는 방 사람이 바뀌어도 끝난 판의 점수·순위가 그대로 남는다', () => {
    let state = startAnyGame(createGame('catchmind', ['a', 'b']), 0, random).state;
    // 매 라운드 b가 바로 맞히고, 다음 라운드로 넘긴다
    for (let t = 1; state.phase === 'playing'; t += CATCHMIND_RULES.revealMs + 1) {
      const guesser = state.turn?.drawerId === 'a' ? 'b' : 'a';
      state = guessAnyGame(state, guesser, '고양이', t).state;
      state = tickAnyGame(state, t + CATCHMIND_RULES.revealMs, random).state;
    }
    expect(state.phase).toBe('result');
    const before = gameView(state, 0).ranking;
    expect(before?.every((r) => r.score > 0)).toBe(true);

    // 결과를 보는 동안 c가 들어오고 a가 나가도 순위는 끝난 판 그대로
    const shown = gameView(shownState(state, ['b', 'c']), 0);
    expect(shown.ranking).toEqual(before);
    expect(shown.players).toEqual(['a', 'b']);
    // 대기 화면으로 돌아가면 지금 방 사람으로
    expect(shownState(createGame('catchmind', ['a']), ['a', 'c']).players).toEqual(['a', 'c']);
  });
});
