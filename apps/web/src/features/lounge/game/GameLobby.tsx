import type { GameView, RankEntry } from '@lounge/shared';
import type { ReactNode } from 'react';

type Props = {
  view: GameView;
  meId: string;
  isHost: boolean;
  nicknameOf: (userId: string) => string;
  /** 게임마다 다른 규칙 설명 */
  rules: ReactNode;
  description: string;
  onStart: () => void;
  onQuit: () => void;
};

/** 모든 게임 공통: 대기 화면(규칙·참가자·시작)과 결과 화면(순위·한 판 더) */
export function GameLobby({ view, meId, isHost, nicknameOf, rules, description, onStart, onQuit }: Props) {
  if (view.phase === 'result') {
    return (
      <ResultCard view={view} meId={meId} isHost={isHost} nicknameOf={nicknameOf} onStart={onStart} onQuit={onQuit} />
    );
  }

  return (
    <div className="game-lobby">
      <div className="game-lobby-head">
        <h2 className="game-lobby-title">{view.name}</h2>
        <p className="game-lobby-sub">{description}</p>
      </div>
      <dl className="game-rules">{rules}</dl>
      <div className="game-lobby-players">
        <span className="game-lobby-label">참가자 {view.players.length}명</span>
        <ul className="player-chips">
          {view.players.map((id) => (
            <li key={id} className="player-chip">
              {nicknameOf(id)}
            </li>
          ))}
        </ul>
      </div>
      {isHost ? (
        <div className="game-actions">
          <button type="button" className="btn btn-primary" onClick={onStart}>
            시작하기
          </button>
          <button type="button" className="btn btn-ghost" onClick={onQuit}>
            게임 닫기
          </button>
        </div>
      ) : (
        <p className="game-lobby-sub">방장이 시작하기를 기다리고 있어요</p>
      )}
    </div>
  );
}

/** 시상대 칸 순서: 2등 · 1등 · 3등 (가운데가 가장 높다) */
const PODIUM_ORDER = [1, 0, 2];
/** 발판 자리 번호 (2·1·3). 사람이 없는 발판도 이 번호로 비워 둔다 */
const STEP_NUMBER = [2, 1, 3];

/** 판이 끝났을 때 게임 창 한가운데에 띄우는 최종 결과: 위 3명은 시상대, 나머지는 순위표 */
function ResultCard({
  view,
  meId,
  isHost,
  nicknameOf,
  onStart,
  onQuit,
}: Pick<Props, 'view' | 'meId' | 'isHost' | 'nicknameOf' | 'onStart' | 'onQuit'>) {
  const ranking = view.ranking ?? [];
  const mine = ranking.find((r) => r.userId === meId);
  // 올림픽 시상대처럼 발판 셋은 늘 나란히 (2명이면 3번 발판은 비어 있다)
  const podium = PODIUM_ORDER.map((i, slot) => ({ entry: ranking[i], step: STEP_NUMBER[slot]! }));
  const rest = ranking.slice(3);
  const name = (r: RankEntry) => (r.userId === meId ? `${nicknameOf(r.userId)} (나)` : nicknameOf(r.userId));

  return (
    <div className="game-result">
      <section className="result-card" aria-labelledby="result-title">
        <header className="result-head">
          <h2 id="result-title" className="result-title">
            최종 결과
          </h2>
        </header>

        <ol className="podium" aria-label="1등부터 3등">
          {podium.map(({ entry: r, step }) => {
            // 같은 점수면 같은 등수라 발판 높이·숫자는 실제 등수를 따른다 (공동 1등이면 1 발판이 둘)
            const rank = r ? Math.min(r.rank, 3) : step;
            return (
              <li
                key={step}
                className={`podium-spot is-rank-${rank}${r ? '' : ' is-empty'}${r?.userId === meId ? ' is-me' : ''}`}
                aria-label={r ? `${rank}등 ${nicknameOf(r.userId)} ${r.score}점` : `${step}등 없음`}
              >
                <span className="podium-name">
                  {r?.rank === 1 && (
                    <span className="podium-crown" aria-hidden="true">
                      👑
                    </span>
                  )}
                  {r ? name(r) : ' '}
                </span>
                <span className="podium-score">{r ? `${r.score}점` : ' '}</span>
                <span className="podium-block" aria-hidden="true">
                  {rank}
                </span>
              </li>
            );
          })}
        </ol>

        {rest.length > 0 && (
          <ol className="ranking" aria-label="4등부터">
            {rest.map((r) => (
              <li key={r.userId} className={`ranking-item${r.userId === meId ? ' is-me' : ''}`}>
                <span className="ranking-rank">{r.rank}등</span>
                <span className="ranking-name">{name(r)}</span>
                <span className="ranking-score">{r.score}점</span>
              </li>
            ))}
          </ol>
        )}

        <p className="result-mine">
          {mine ? (
            <>
              내 순위 <strong>{mine.rank}등</strong> · {mine.score}점
            </>
          ) : (
            '이번 판은 구경했어요. 다음 판부터 같이 해요'
          )}
        </p>

        {isHost ? (
          <div className="game-actions">
            <button type="button" className="btn btn-primary" onClick={onStart}>
              한 판 더
            </button>
            <button type="button" className="btn btn-ghost" onClick={onQuit}>
              게임 끝내기
            </button>
          </div>
        ) : (
          <p className="result-wait">방장이 다음 판을 정하고 있어요</p>
        )}
      </section>
    </div>
  );
}

/** 점수판 (진행 중) */
export function Scoreboard({
  view,
  nicknameOf,
  markDrawer = false,
}: {
  view: GameView;
  nicknameOf: (id: string) => string;
  markDrawer?: boolean;
}) {
  return (
    <ol className="scoreboard" aria-label="점수">
      {view.players.map((id) => {
        const drawing = markDrawer && id === view.drawerId;
        const guessed = view.guessedIds.includes(id);
        return (
          <li key={id} className={`score-chip${guessed ? ' is-guessed' : ''}`}>
            {drawing && <span aria-label="그리는 사람">✏️ </span>}
            {guessed && <span aria-label="맞힘">✓ </span>}
            {nicknameOf(id)} <strong>{view.scores[id] ?? 0}</strong>
          </li>
        );
      })}
    </ol>
  );
}
