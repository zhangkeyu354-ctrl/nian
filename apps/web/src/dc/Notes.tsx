/** 情报记录：按编号看两队以前的线索，记下自己猜的词；下面是每一轮的经过。 */
import { useState } from "react";
import type { Team } from "../../../../packages/decrypto/src/index.ts";
import { NO_CLUE, Sheet, TC, notesFor, other, type Guesses, type View } from "./parts.tsx";
import { cue } from "./sfx.ts";

export function NotesSheet({ v, start, onClose, guesses }: { v: View; start: Team; onClose: () => void; guesses: Guesses }) {
  const [team, setTeam] = useState<Team>(start), mine = team === v.myTeam;
  return (
    <Sheet title="情报记录" onClose={onClose}>
      <div className="dc-seg wide" role="tablist">
        {[v.myTeam, other(v.myTeam)].map((k) => <button type="button" key={k} role="tab" aria-selected={team === k} className={team === k ? "on" : ""} onClick={() => { cue("page"); setTeam(k); }}>{k === v.myTeam ? "我队" : "对手"}</button>)}
      </div>
      {!mine && <p className="dc-note">猜到对手的词就写下来，只有你看得到，接线板上也会显示。</p>}
      <NoteColumns v={v} team={team} words={mine ? v.myWords : null} guesses={mine ? undefined : guesses} />
      <RoundTable v={v} team={team} />
    </Sheet>
  );
}
export function NoteColumns({ v, team, words, guesses }: { v: View; team: Team; words: string[] | null; guesses?: Guesses }) {
  return (
    <ul className={"dc-cols " + TC[team]}>
      {notesFor(v, team).map((c, i) => (
        <li key={i}>
          <span className="n dc-digits">{i + 1}</span>
          <div>
            {words ? <b>{words[i]}</b> : guesses ? <input value={guesses[0][i]} maxLength={12} onChange={(e) => guesses[1](i, e.target.value)} placeholder="猜猜是什么词" aria-label={`猜对手 ${i + 1} 号词`} /> : null}
            <p className="dc-chips">{c.length ? c.map((x, k) => <i key={k}>{x}</i>) : <small>还没有线索</small>}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
export function RoundTable({ v, team }: { v: View; team: Team }) {
  const log = v.teams[team].log;
  if (!log.length) return null;
  return (
    <table className="dc-log">
      <thead><tr><th>轮</th><th>加密、线索</th><th>密码</th><th>结果</th></tr></thead>
      <tbody>{log.map((r, i) => (
        <tr key={i}>
          <td className="dc-digits">{i + 1}</td>
          <td><small>{v.players[r.encryptor]?.name}</small>{r.clues.map((c) => c.trim() || NO_CLUE).join("、")}</td>
          <td className="dc-digits code">{r.code.join("")}</td>
          <td>{r.interceptOk && <i className="bad">被截</i>}{!r.decodeOk && <i className="bad">失误</i>}{r.decodeOk && !r.interceptOk && <i className="good">安全</i>}</td>
        </tr>
      ))}</tbody>
    </table>
  );
}
