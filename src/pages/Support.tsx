import { useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { IconArrowLeft, IconMessageCircle, IconPaperclip, IconPlus, IconLock, IconScale, IconFile, IconX } from '@tabler/icons-react';
import { useStore } from '../store/store';
import { Badge, ConfirmDialog, Empty, Field, Modal, ReasonDialog, Tabs } from '../components/ui';
import { Line, PageHead, SearchBox } from '../components/kit';
import type { Case } from '../data/types';
import { ME } from '../data/seed';
import { companyName, fmtStamp, listingName, money } from '../data/utils';
import { split, staff } from '../data/rules';
import { agentRefund, stamp } from '../data/actions';
import { NewCaseModal } from './Bookings';

type STab = 'My cases' | 'New' | 'All open' | 'Disputes' | 'Waiting on customer' | 'Resolved';
const TABS: STab[] = ['My cases', 'New', 'All open', 'Disputes', 'Waiting on customer', 'Resolved'];
const inTab = (c: Case, t: STab) =>
  t === 'New' ? c.status === 'New' : t === 'My cases' ? c.assignee === ME.name && c.status !== 'Resolved' : t === 'All open' ? c.status !== 'Resolved' : t === 'Disputes' ? c.type === 'Dispute' && c.status !== 'Resolved' : t === 'Waiting on customer' ? c.status === 'Waiting on customer' : c.status === 'Resolved';

export function SupportList() {
  const { state } = useStore();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [tab, setTab] = useState<STab>((params.get('tab') as STab) || 'My cases');
  const [q, setQ] = useState('');
  const [newCase, setNewCase] = useState(false);
  const list = state.cases.filter((c) => inTab(c, tab) && (c.id + c.subject + c.bookingId + c.raisedBy + (c.assignee ?? '')).toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <PageHead
        title="Support cases and disputes"
        text="Contractors and suppliers open cases on a booking. Take new cases from the queue, reply to both sides, and decide disputes with evidence. Refunds over $500 go to Finance for approval."
        actions={
          <button className="btn btn-primary" onClick={() => setNewCase(true)}>
            <IconPlus size={18} /> Open a case
          </button>
        }
      />
      <section className="card">
        <div className="row between wrap">
          <Tabs tabs={TABS} value={tab} onChange={setTab} counts={Object.fromEntries(TABS.map((t) => [t, state.cases.filter((c) => inTab(c, t)).length]))} />
          <SearchBox value={q} onChange={setQ} placeholder="Case, booking or company" />
        </div>
        {list.length === 0 ? (
          <Empty title={tab === 'New' ? 'No new cases in the queue' : tab === 'My cases' ? 'You have no open cases' : 'No cases here'} text={tab === 'My cases' ? 'Take a case from the New tab.' : 'Try another tab.'} icon={<IconMessageCircle size={28} />} />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Case</th>
                  <th>Booking</th>
                  <th>Type</th>
                  <th>Raised by</th>
                  <th>Assigned to</th>
                  <th>Priority</th>
                  <th>Opened</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {list.map((c) => (
                  <tr key={c.id} className="click" onClick={() => nav(`/support/${c.id}`)}>
                    <td>
                      <div className="strong">{c.id}</div>
                      <div className="tiny muted">{c.subject}</div>
                    </td>
                    <td className="small">{c.bookingId}</td>
                    <td>
                      <Badge tone={c.type === 'Dispute' ? 'red' : 'grey'}>{c.type}</Badge>
                    </td>
                    <td className="small">{c.raisedBy}</td>
                    <td className="small">{c.assignee === ME.name ? <b>You</b> : c.assignee ?? <span style={{ color: 'var(--orange-ink)' }}>Nobody yet</span>}</td>
                    <td>
                      <Badge>{c.priority}</Badge>
                    </td>
                    <td className="small">{fmtStamp(c.opened)}</td>
                    <td>
                      <Badge>{c.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {newCase && <NewCaseModal onClose={() => setNewCase(false)} />}
    </>
  );
}

function DecideModal({ c, onClose }: { c: Case; onClose: () => void }) {
  const { state, update } = useStore();
  const b = state.bookings.find((x) => x.id === c.bookingId)!;
  const m = split(state, b);
  const [outcome, setOutcome] = useState('Supplier is right');
  const [amount, setAmount] = useState('0');
  const [text, setText] = useState('');
  const [err, setErr] = useState<Record<string, string>>({});
  const refund = outcome === 'Supplier is right' ? 0 : Number(amount) || 0;
  const submit = () => {
    const e: Record<string, string> = {};
    if (outcome !== 'Supplier is right' && (refund <= 0 || refund > m.captured)) e.amount = `Enter an amount between $1 and ${money(m.captured)} (what the contractor paid).`;
    if (text.trim().length < 5) e.text = 'Explain the decision. Both sides will read it.';
    setErr(e);
    if (Object.keys(e).length) return;
    const resolution = `${outcome}. ${text.trim()}${refund ? (refund > ME.refundLimit ? ` Refund of ${money(refund)} sent to Finance for approval.` : ` Refund: ${money(refund)}.`) : ''}`;
    update(
      (s) => {
        const x = s.cases.find((y) => y.id === c.id)!;
        x.status = 'Resolved';
        x.resolution = resolution;
        x.refund = refund || undefined;
        x.messages.push({ from: ME.name, side: 'staff', text: `Decision: ${resolution}`, time: stamp() });
        const bk = s.bookings.find((y) => y.id === c.bookingId)!;
        bk.dispute = 'Resolved';
        bk.timeline.push({ time: stamp(), text: `Dispute decided by ${ME.name}: ${outcome}` });
        if (refund) agentRefund(s, bk.id, refund, `Dispute ${c.id}: ${outcome}`, ME.name, ME.refundLimit, c.id);
      },
      { history: `Decided dispute ${c.id} (${c.bookingId}): ${resolution}`, area: 'Support', toast: 'Decision sent to both sides', notify: { text: `${c.id} decided: ${outcome}`, link: `/support/${c.id}` } },
    );
    onClose();
  };
  return (
    <Modal
      title="Decide this dispute"
      sub="Look at the delivery and return tickets and both messages first. The decision is final and is sent to both sides."
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose}>
            Go back
          </button>
          <button className="btn btn-primary" onClick={submit}>
            Send decision
          </button>
        </>
      }
    >
      <div className="field">
        <label>Decision</label>
        {['Supplier is right', 'Contractor is right', 'Split the difference'].map((o) => (
          <label key={o} className="check">
            <input type="radio" checked={outcome === o} onChange={() => setOutcome(o)} /> {o}
            {o === 'Supplier is right' ? ' (the charge stays, no refund)' : o === 'Contractor is right' ? ' (refund the disputed amount)' : ' (part refund)'}
          </label>
        ))}
      </div>
      {outcome !== 'Supplier is right' && (
        <Field label="Refund to the contractor ($)" error={err.amount} hint={`Contractor paid ${money(m.captured)}. You can refund up to ${money(ME.refundLimit)} yourself; a larger refund goes to ${ME.finance} (Finance) for approval.`}>
          <input className={`input ${err.amount ? 'invalid' : ''}`} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))} />
        </Field>
      )}
      <Field label="Explain the decision" error={err.text}>
        <textarea className={`textarea ${err.text ? 'invalid' : ''}`} value={text} onChange={(e) => setText(e.target.value)} placeholder="For example: Delivery photos 3 and 4 show the teeth were fine. The fuel was delivered full." />
      </Field>
    </Modal>
  );
}

export function SupportDetail() {
  const { id } = useParams();
  const { state, update } = useStore();
  const nav = useNavigate();
  const [text, setText] = useState('');
  const [internal, setInternal] = useState(false);
  const [files, setFiles] = useState<string[]>([]);
  const [err, setErr] = useState('');
  const [modal, setModal] = useState<'' | 'decide' | 'resolve' | 'reopen' | 'take' | 'takeover' | 'handover'>('');
  const [handTo, setHandTo] = useState('');
  const [handNote, setHandNote] = useState('');
  const [handErr, setHandErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const evRef = useRef<HTMLInputElement>(null);
  const c = state.cases.find((x) => x.id === id);
  if (!c) return <Empty title="Case not found" action={<Link className="btn btn-secondary" to="/support">Back to cases</Link>} />;
  const b = state.bookings.find((x) => x.id === c.bookingId);
  const mine = c.assignee === ME.name;
  const others = staff(state).filter((u) => u.status === 'Active' && u.role === 'Support Agent' && u.name !== ME.name);
  const canWork = mine && c.status !== 'Resolved';
  const tickets = state.jobs.filter((j) => j.bookingId === c.bookingId && j.ticket);
  const set = (fn: (x: Case) => void, history: string, toast: string, tone: 'success' | 'info' | 'warning' = 'success') =>
    update(
      (s) => {
        fn(s.cases.find((y) => y.id === c.id)!);
      },
      { history: `${c.id}: ${history}`, area: 'Support', toast, tone },
    );
  const send = () => {
    if (text.trim().length < 2 && files.length === 0) return setErr('Write a message or add a file.');
    set(
      (x) => {
        x.messages.push({ from: ME.name, side: 'staff', text: text.trim() || 'Sent files', time: stamp(), internal: internal || !canWork, files: files.length ? files : undefined });
      },
      internal || !canWork ? 'added an internal note' : 'replied to both sides',
      internal || !canWork ? 'Internal note added' : 'Reply sent to the contractor and the supplier',
    );
    setText('');
    setFiles([]);
    setErr('');
  };
  return (
    <>
      <button className="back" onClick={() => nav('/support')}>
        <IconArrowLeft size={16} /> All cases
      </button>
      <div className="page-head">
        <div>
          <div className="row gap-8">
            <Badge tone={c.type === 'Dispute' ? 'red' : 'grey'}>{c.type}</Badge>
            <Badge>{c.status}</Badge>
            <Badge>{c.priority}</Badge>
          </div>
          <h2 style={{ fontSize: 24, marginTop: 8 }}>
            {c.id} · {c.subject}
          </h2>
          <p>
            Raised by {c.raisedBy} on {fmtStamp(c.opened)} · booking <Link to={`/bookings/${c.bookingId}`}>{c.bookingId}</Link>
          </p>
        </div>
        <div className="row wrap">
          {c.status === 'New' && (
            <button className="btn btn-primary" onClick={() => setModal('take')}>
              Take this case
            </button>
          )}
          {!mine && c.assignee && c.status !== 'Resolved' && (
            <button className="btn btn-secondary" onClick={() => setModal('takeover')}>
              Take over
            </button>
          )}
          {canWork && (
            <button className="btn btn-secondary" onClick={() => setModal('handover')}>
              Hand over
            </button>
          )}
          {canWork && c.type === 'Dispute' && (
            <button className="btn btn-primary" onClick={() => setModal('decide')}>
              <IconScale size={18} /> Decide dispute
            </button>
          )}
          {canWork && c.type !== 'Dispute' && (
            <button className="btn btn-primary" onClick={() => setModal('resolve')}>
              Mark as resolved
            </button>
          )}
          {canWork && c.status !== 'Waiting on customer' && (
            <button className="btn btn-secondary" onClick={() => set((x) => (x.status = 'Waiting on customer'), 'waiting on customer', 'Marked as waiting on the customer', 'info')}>
              Waiting on customer
            </button>
          )}
          {c.status === 'Resolved' && mine && (
            <button className="btn btn-secondary" onClick={() => setModal('reopen')}>
              Reopen case
            </button>
          )}
        </div>
      </div>
      {c.resolution && <div className="banner success">Resolution: {c.resolution}</div>}
      {c.status === 'New' && <div className="banner warning small">Nobody has this case yet. Take it to reply to the contractor and the supplier.</div>}
      {!mine && c.assignee && c.status !== 'Resolved' && (
        <div className="banner info small">
          {c.assignee} is handling this case. You can read it and add an internal note. Take it over only if {c.assignee.split(' ')[0]} asks you to.
        </div>
      )}

      <div className="grid g-wide">
        <section className="card">
          <div className="card-head">
            <h3>Conversation</h3>
            <span className="sub">Yellow notes are internal and only seen by RigSetGo staff</span>
          </div>
          <div className="thread">
            {c.messages.map((m, i) => (
              <div key={i} className={`msg ${m.side === 'staff' ? 'me' : ''} ${m.internal ? 'internal' : ''}`}>
                <div className="tiny strong">
                  {m.internal && <IconLock size={12} style={{ verticalAlign: -1 }} />} {m.from}
                  {m.internal ? ' · internal note' : ''}
                </div>
                <div className="small" style={{ marginTop: 4 }}>
                  {m.text}
                </div>
                {m.files && (
                  <div className="row wrap gap-4" style={{ marginTop: 6 }}>
                    {m.files.map((f) => (
                      <span key={f} className="chip" style={{ fontSize: 12 }}>
                        <IconFile size={12} /> {f}
                      </span>
                    ))}
                  </div>
                )}
                <div className="tiny muted" style={{ marginTop: 4 }}>
                  {fmtStamp(m.time)}
                </div>
              </div>
            ))}
          </div>
          {c.status !== 'Resolved' ? (
            <div className="col gap-8">
              <div className="pills">
                <button className={!internal && canWork ? 'active' : ''} disabled={!canWork} title={canWork ? '' : 'Take the case first'} onClick={() => setInternal(false)}>
                  Reply to both sides
                </button>
                <button className={internal || !canWork ? 'active' : ''} onClick={() => setInternal(true)}>
                  <IconLock size={14} /> Internal note
                </button>
              </div>
              <textarea className={`textarea ${err ? 'invalid' : ''}`} value={text} onChange={(e) => setText(e.target.value)} placeholder={internal || !canWork ? 'Only RigSetGo staff will see this' : 'The contractor and the supplier will both see this'} />
              {err && <span className="error">{err}</span>}
              <div className="row wrap gap-8">
                {files.map((f) => (
                  <span key={f} className="chip">
                    {f}
                    <button aria-label={`Remove ${f}`} onClick={() => setFiles(files.filter((x) => x !== f))}>
                      <IconX size={14} />
                    </button>
                  </span>
                ))}
              </div>
              <div className="row between">
                <button className="btn btn-sm btn-ghost" onClick={() => fileRef.current?.click()}>
                  <IconPaperclip size={16} /> Add files
                </button>
                <input ref={fileRef} type="file" multiple hidden onChange={(e) => setFiles([...files, ...Array.from(e.target.files ?? []).map((f) => f.name)])} />
                <button className="btn btn-primary" onClick={send}>
                  {internal || !canWork ? 'Add note' : 'Send reply'}
                </button>
              </div>
            </div>
          ) : (
            <div className="muted small">This case is resolved. Reopen it to reply.</div>
          )}
        </section>
        <div className="col gap-24">
          <section className="card">
            <div className="card-head">
              <h3>Handling</h3>
            </div>
            <Line label="Assigned to">{mine ? 'You' : c.assignee ?? 'Nobody yet'}</Line>
            <Field label="Priority">
              <select className="select" value={c.priority} disabled={!canWork} onChange={(e) => set((x) => (x.priority = e.target.value as Case['priority']), `priority set to ${e.target.value}`, `Priority: ${e.target.value}`, 'info')}>
                <option>Normal</option>
                <option>High</option>
              </select>
            </Field>
          </section>
          {b && (
            <section className="card">
              <div className="card-head">
                <h3>Booking</h3>
                <Link className="link" to={`/bookings/${b.id}`}>
                  Open
                </Link>
              </div>
              <div className="col gap-0">
                <Line label="Equipment">{listingName(state, b.listingId)}</Line>
                <Line label="Contractor">{companyName(state, b.contractorId)}</Line>
                <Line label="Supplier">{companyName(state, b.supplierId)}</Line>
                <Line label="Contractor paid">{money(split(state, b).captured)}</Line>
                <Line label="Status">
                  <Badge>{b.status}</Badge>
                </Line>
              </div>
            </section>
          )}
          <section className="card">
            <div className="card-head">
              <h3>Evidence</h3>
              {canWork && (
                <button className="btn btn-sm btn-ghost" onClick={() => evRef.current?.click()}>
                  <IconPaperclip size={16} /> Add
                </button>
              )}
              <input
                ref={evRef}
                type="file"
                multiple
                hidden
                onChange={(e) => {
                  const names = Array.from(e.target.files ?? []).map((f) => f.name);
                  if (names.length) set((x) => x.evidence.push(...names), `added evidence: ${names.join(', ')}`, 'Evidence added');
                }}
              />
            </div>
            {c.evidence.length === 0 && tickets.length === 0 && <div className="muted small">No evidence yet.</div>}
            {c.evidence.map((e) => (
              <div key={e} className="row small">
                <IconFile size={16} color="var(--navy)" /> {e}
              </div>
            ))}
            {tickets.map((j) => (
              <Link key={j.id} to={`/deliveries/${j.id}`} className="row small">
                <IconFile size={16} color="var(--navy)" /> {j.type} ticket · {j.ticket!.photos} photos · signed by {j.ticket!.signedBy}
              </Link>
            ))}
          </section>
        </div>
      </div>
      {modal === 'decide' && <DecideModal c={c} onClose={() => setModal('')} />}
      {modal === 'take' && (
        <ConfirmDialog
          title={`Take ${c.id}?`}
          text="The case becomes yours. The contractor and the supplier see that you are handling it."
          confirmLabel="Take this case"
          onConfirm={() =>
            set((x) => {
              x.assignee = ME.name;
              x.status = 'Assigned';
              x.messages.push({ from: 'RigSetGo', side: 'staff', text: `${ME.name} is now handling this case.`, time: stamp() });
            }, `taken by ${ME.name}`, 'The case is yours')
          }
          onClose={() => setModal('')}
        />
      )}
      {modal === 'takeover' && (
        <ReasonDialog
          title={`Take over ${c.id} from ${c.assignee}?`}
          text={`${c.assignee} will be told. Use this when they are away or asked you to.`}
          label="Why are you taking it over?"
          confirmLabel="Take over"
          onConfirm={(r) =>
            set((x) => {
              x.messages.push({ from: ME.name, side: 'staff', text: `Took over from ${x.assignee}: ${r}`, time: stamp(), internal: true });
              x.assignee = ME.name;
              if (x.status === 'New') x.status = 'Assigned';
            }, `taken over from ${c.assignee}: ${r}`, 'The case is yours')
          }
          onClose={() => setModal('')}
        />
      )}
      {modal === 'handover' && (
        <Modal
          title={`Hand over ${c.id}`}
          sub="Give the case to another Support Agent, or put it back in the New queue."
          onClose={() => setModal('')}
          footer={
            <>
              <button className="btn btn-secondary" onClick={() => setModal('')}>
                Cancel
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  if (!handTo) return setHandErr('Choose who gets the case.');
                  if (handNote.trim().length < 3) return setHandErr('Write a short note so the next person knows where things stand.');
                  const back = handTo === 'queue';
                  set((x) => {
                    x.messages.push({ from: ME.name, side: 'staff', text: `Handed over${back ? ' to the New queue' : ` to ${handTo}`}: ${handNote.trim()}`, time: stamp(), internal: true });
                    x.assignee = back ? undefined : handTo;
                    if (back) x.status = 'New';
                  }, back ? `put back in the New queue: ${handNote.trim()}` : `handed over to ${handTo}: ${handNote.trim()}`, back ? 'Case put back in the queue' : `Case handed over to ${handTo}`, 'info');
                  setModal('');
                  setHandTo('');
                  setHandNote('');
                  setHandErr('');
                }}
              >
                Hand over
              </button>
            </>
          }
        >
          <Field label="Give the case to">
            <select className="select" value={handTo} onChange={(e) => setHandTo(e.target.value)}>
              <option value="" disabled>
                Choose
              </option>
              {others.map((u) => (
                <option key={u.id} value={u.name}>
                  {u.name} · {u.role}
                </option>
              ))}
              <option value="queue">Back to the New queue</option>
            </select>
          </Field>
          <Field label="Note for the next person (internal)" error={handErr}>
            <textarea className={`textarea ${handErr ? 'invalid' : ''}`} value={handNote} onChange={(e) => setHandNote(e.target.value)} placeholder="For example: Waiting for Mark Rivera's photos. Contractor prefers phone calls." />
          </Field>
        </Modal>
      )}
      {modal === 'resolve' && (
        <ReasonDialog
          title="Mark this case as resolved?"
          text="Both sides will see how it was resolved. The case can be reopened later."
          label="How was it resolved?"
          confirmLabel="Resolve case"
          onConfirm={(r) =>
            set((x) => {
              x.status = 'Resolved';
              x.resolution = r;
              x.messages.push({ from: ME.name, side: 'staff', text: `Resolved: ${r}`, time: stamp() });
            }, `resolved: ${r}`, 'Case resolved')
          }
          onClose={() => setModal('')}
        />
      )}
      {modal === 'reopen' && (
        <ReasonDialog
          title="Reopen this case?"
          label="Why are you reopening it?"
          confirmLabel="Reopen"
          onConfirm={(r) =>
            update(
              (s) => {
                const x = s.cases.find((y) => y.id === c.id)!;
                x.status = 'Assigned';
                x.assignee = x.assignee ?? ME.name;
                x.resolution = undefined;
                x.messages.push({ from: ME.name, side: 'staff', text: `Reopened: ${r}`, time: stamp(), internal: true });
                if (x.type === 'Dispute') s.bookings.find((y) => y.id === x.bookingId)!.dispute = 'Open';
              },
              { history: `${c.id}: reopened: ${r}`, area: 'Support', toast: 'Case reopened', tone: 'info' },
            )
          }
          onClose={() => setModal('')}
        />
      )}
    </>
  );
}
