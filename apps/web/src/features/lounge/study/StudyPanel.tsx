import {
  formatStudyTime,
  rankStudy,
  STUDY_AWAY_LIMIT_MS,
  STUDY_SUBJECT_MAX,
  studiedMs,
  type StudyEntry,
} from '@lounge/shared';
import { useEffect, useId, useState, type FormEvent } from 'react';
import { apiGet } from '../../../shared/api/http';
import { useMember } from '../../../shared/auth/useMember';
import { serverNow } from '../../../shared/realtime/connection';
import type { Member } from '../model/room';
import './study.css';

type Props = {
  entries: StudyEntry[];
  /** 지금 방에 있는 사람 (들어온 순서) */
  members: Member[];
  meId: string;
  onStart: (subject: string) => Promise<unknown>;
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

/** 로그인했으면 내 캠퍼스 플래너 시간표의 과목을 추천한다 (내 화면에만 쓰고 아무에게도 보내지 않는다) */
function useMyCourses(): string[] {
  const member = useMember();
  const [courses, setCourses] = useState<string[]>([]);
  useEffect(() => {
    if (!member) return;
    let alive = true;
    apiGet<{ courseName: string }[]>('/api/schedule/timetable').then(
      (list) => alive && setCourses([...new Set(list.map((c) => c.courseName))]),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [member]);
  return member ? courses : [];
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
        void onRest().then(() => onNotice('5분 넘게 자리를 비워서 쉬는 중으로 바꿨어요'));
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
  const courses = useMyCourses();
  const coursesId = useId();
  const people = members.filter((m) => !m.isBot);
  const byUser = new Map(entries.map((e) => [e.userId, e]));
  const mine = byUser.get(meId);
  const studying = mine?.status === 'studying';
  const [subject, setSubject] = useState(mine?.subject ?? '');
  const [busy, setBusy] = useState(false);
  useAwayRest(studying, onRest, onNotice);

  const ranking = rankStudy(
    entries,
    people.map((m) => m.id),
    now,
  );
  const studyingCount = people.filter((m) => byUser.get(m.id)?.status === 'studying').length;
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

  function start(e: FormEvent) {
    e.preventDefault();
    void act(() => onStart(subject.trim()));
  }

  return (
    <section className="study" aria-label="공부방">
      <header className="study-head">
        <h2 className="study-title">열람실</h2>
        <p className="study-sub">공부 중 {studyingCount}명 · 공부 중에는 채팅이 잠겨요</p>
      </header>

      <div className="study-body">
        <ol className="desks" aria-label="책상">
          {people.map((m) => {
            const entry = byUser.get(m.id);
            const on = entry?.status === 'studying';
            const isMe = m.id === meId;
            return (
              <li key={m.id} className={`desk${on ? ' is-on' : ''}${isMe ? ' is-me' : ''}`}>
                <span className="desk-lamp" aria-hidden="true">
                  <span className="desk-lamp-head" />
                  <span className="desk-lamp-pole" />
                </span>
                <span className="desk-name">
                  {m.nickname}
                  {isMe && ' (나)'}
                </span>
                <span className="desk-time">{formatStudyTime(entry ? studiedMs(entry, now) : 0)}</span>
                <span className="desk-state">
                  {on ? (entry.subject ? `${entry.subject} 공부 중` : '공부 중') : '☕ 쉬는 중'}
                </span>
              </li>
            );
          })}
        </ol>

        <aside className="study-rank" aria-label="이 방 순위">
          <h3 className="study-rank-title">이 방 순위</h3>
          <ol className="study-rank-list">
            {ranking.map((r) => (
              <li key={r.userId} className={`study-rank-item${r.userId === meId ? ' is-me' : ''}`}>
                <span className="study-rank-no">{r.rank}등</span>
                <span className="study-rank-name">{nicknameOf(r.userId)}</span>
                <span className="study-rank-time">{formatStudyTime(r.ms)}</span>
              </li>
            ))}
          </ol>
          <p className="study-rank-note">이 방에서 공부한 시간만 세요</p>
        </aside>
      </div>

      <div className="study-controls">
        {studying ? (
          <>
            <p className="study-mine" aria-live="polite">
              {mine.subject ? `${mine.subject} 공부 중` : '공부 중'} ·{' '}
              <strong>{formatStudyTime(studiedMs(mine, now))}</strong>
            </p>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void act(onRest)}>
              ☕ 쉬기
            </button>
          </>
        ) : (
          <form className="study-start" onSubmit={start}>
            <label className="sr-only" htmlFor="study-subject">
              공부할 과목 (선택)
            </label>
            <input
              id="study-subject"
              className="input"
              placeholder="공부할 과목 (선택)"
              autoComplete="off"
              maxLength={STUDY_SUBJECT_MAX}
              list={courses.length > 0 ? coursesId : undefined}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
            {courses.length > 0 && (
              <datalist id={coursesId}>
                {courses.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            )}
            <button type="submit" className="btn btn-primary" disabled={busy}>
              ▶ 공부 시작
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
