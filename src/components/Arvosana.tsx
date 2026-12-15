// Moduulin arvosana: yksi napautus tallentaa, uusi napautus samaan arvosanaan poistaa (Kumoa).
// Vieressä aineen keskiarvo. Näkyy, kun koe on pidetty tai arvosana on jo merkitty.
import { toast } from '../App';
import { updateModule, type Grade, type Module, type Subject } from '../lib/db';
import { GRADES, GRADE_NAME, average, fmtAvg } from '../lib/grades';
import { daysTo, plural } from '../lib/stats';
import { longDay } from './DatePick';

export function Arvosana({ m, subject, mods, exam }: { m: Module; subject?: Subject; mods: Module[]; exam?: string }) {
  const set = (g: Grade) => {
    if (m.grade !== g) return updateModule(m.id, { grade: g });
    updateModule(m.id, { grade: undefined });
    toast('Arvosana poistettu.', { label: 'Kumoa', run: () => updateModule(m.id, { grade: g }) });
  };
  const a = average(mods);
  const past = exam && (daysTo(exam) ?? 0) < 0;
  const info =
    m.grade == null
      ? `${past ? `Koe oli ${longDay(exam)}. ` : ''}Merkitse arvosana, kun saat sen.`
      : a
        ? `${subject ? `${subject.name}: ` : ''}keskiarvo ${fmtAvg(a.avg)} · ${plural(a.n, 'arvosana', 'arvosanaa')}`
        : `${m.grade} = ${GRADE_NAME[m.grade]}`;
  return (
    <section className="card inset grade" aria-labelledby="gr-h">
      <div>
        <h2 id="gr-h">Arvosana</h2>
        <p className="small muted" aria-live="polite">{info}</p>
      </div>
      <div className="seg grade-seg" role="group" aria-label="Moduulin arvosana">
        {GRADES.map((g) => (
          <button key={g} aria-pressed={m.grade === g} aria-label={GRADE_NAME[g] ? `${g}, ${GRADE_NAME[g]}` : undefined} title={GRADE_NAME[g] ? `${g} = ${GRADE_NAME[g]}` : undefined} onClick={() => set(g)}>
            {g}
          </button>
        ))}
      </div>
    </section>
  );
}
