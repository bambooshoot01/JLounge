import { formatStudyTime, rankStudy, STUDY_AWAY_LIMIT_MS, studiedMs, type StudyEntry } from '@lounge/shared';
import { useEffect, useState } from 'react';
import { serverNow } from '../../../shared/realtime/connection';
import type { Member } from '../model/room';
import { BookIcon } from './BookIcon';
import './study.css';

type Props = {
  entries: StudyEntry[];
  /** 지금 방에 있는 사람 (들어온 순서) */
  members: Member[];
  meId: string;
  onStart: () => Promise<unknown>;
  onRest: () => Promise<unknown>;
  /** 나에게만 보이는 안내 (자리를 비워 쉬는 중으로 바뀌었을 때) */
  onNotice: (text: string) => void;
};

/** 1초마다 서버 시각 (공부 시간은 "시작 시각"만 받고 화면이 센다) */
function useServerClock(): number {
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    const id = window.setInterval(() => setNow(serverNow()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

/** 공부 중에 다른 탭·창에 5분 넘게 가 있으면 쉬는 중으로 바꾼다 (명세 11장) */
function useAwayRest(studying: boolean, onRest: () => Promise<unknown>, onNotice: (text: string) => void) {
  useEffect(() => {
    if (!studying) return;
    let timer: number | undefined;
    const onVisibility = () => {
      window.clearTimeout(timer);
      if (!document.hidden) return;
      timer = window.setTimeout(() => {
        void onRest().then(() => onNotice('자리를 비워 쉬는 중이 됐어요'));
      }, STUDY_AWAY_LIMIT_MS);
    };
    onVisibility();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [studying, onRest, onNotice]);
}

/** 공부방: 참가자마다 책상 하나, 내 타이머, 이 방 안 순위 */
export function StudyPanel({ entries, members, meId, onStart, onRest, onNotice }: Props) {
  const now = useServerClock();
  const people = members.filter((m) => !m.isBot);
  const byUser = new Map(entries.map((e) => [e.userId, e]));
  const mine = byUser.get(meId);
  const studying = mine?.status === 'studying';
  const [busy, setBusy] = useState(false);
  useAwayRest(studying, onRest, onNotice);

  const ranking = rankStudy(
    entries,
    people.map((m) => m.id),
    now,
  );
  const nicknameOf = (id: string) => people.find((m) => m.id === id)?.nickname ?? '누군가';

  async function act(task: () => Promise<unknown>) {
    setBusy(true);
    try {
      await task();
    } catch {
      // 거절 이유는 Room 이 채팅에 보여준다
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="study" aria-label="공부방">
      <div className="study-body">
        <ol className="desks" aria-label="책상">
          {people.map((m) => {
            const entry = byUser.get(m.id);
            const on = entry?.status === 'studying';
            const isMe = m.id === meId;
            return (
              <li key={m.id} className={`desk${on ? ' is-on' : ''}${isMe ? ' is-me' : ''}`}>
                <BookIcon open={on} />
                <span className="desk-name">
                  {m.nickname}
                  {isMe && ' (나)'}
                </span>
                <span className="desk-time">{formatStudyTime(entry ? studiedMs(entry, now) : 0)}</span>
                <span className="desk-state">{on ? '공부 중' : '쉬는 중'}</span>
              </li>
            );
          })}
        </ol>

        <aside className="study-rank" aria-label="순위">
          <h3 className="study-rank-title">순위</h3>
          <ol className="study-rank-list">
            {ranking.map((r) => (
              <li key={r.userId} className={`study-rank-item${r.userId === meId ? ' is-me' : ''}`}>
                <span className="study-rank-no">{r.rank}등</span>
                <span className="study-rank-name">{nicknameOf(r.userId)}</span>
                <span className="study-rank-time">{formatStudyTime(r.ms)}</span>
              </li>
            ))}
          </ol>
        </aside>
      </div>

      <div className="study-controls">
        {studying ? (
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void act(onRest)}>
            쉬기
          </button>
        ) : (
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void act(onStart)}>
            공부 시작
          </button>
        )}
      </div>
    </section>
  );
}
