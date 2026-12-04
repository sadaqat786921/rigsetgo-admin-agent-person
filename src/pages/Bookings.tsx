import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { IconArrowLeft, IconClipboardList, IconDownload, IconInfoCircle, IconLock, IconMessagePlus } from '@tabler/icons-react';
import { useStore } from '../store/store';
import { Badge, Empty, Field, Modal, Tabs } from '../components/ui';
import { Line, PageHead, SearchBox, Timeline } from '../components/kit';
import type { Booking, Case } from '../data/types';
import { ME } from '../data/seed';
import { commissionRate, companyName, fmtDate, listingName, money, rentalDays, shortDate } from '../data/utils';
import { downloadCsv, split } from '../data/rules';
import { agentRefund, stamp } from '../data/actions';

type BTab = 'All' | 'Disputes' | 'Pending payment' | 'Upcoming' | 'Active' | 'Completed' | 'Cancelled';
const TABS: BTab[] = ['All', 'Disputes', 'Pending payment', 'Upcoming', 'Active', 'Completed', 'Cancelled'];
const inTab = (b: Booking, t: BTab) =>
  t === 'All'
    ? true
    : t === 'Disputes'
      ? b.dispute === 'Open' || b.dispute === 'Under review'
      : t === 'Pending payment'
        ? b.status === 'Pending payment'
        : t === 'Upcoming'
          ? b.status === 'Confirmed'
          : t === 'Active'
            ? ['Out for delivery', 'Active', 'Return requested'].includes(b.status)
            : t === 'Completed'
              ? ['Returned', 'Completed'].includes(b.status)
              : b.status === 'Cancelled';

export function StatusRow({ b }: { b: Booking }) {
  const items: [string, string][] = [
    ['Booking', b.status],
    ['Payment', b.payment],
    ['Refund', b.refund],
    ['Payout', b.payout],
    ['Dispute', b.dispute],
  ];
  return (
    <div className="split">
      {items.map(([k, v]) => (
        <div key={k}>
          <div className="tiny muted strong">{k}</div>
          <div style={{ marginTop: 6 }}>
            <Badge tone={k === 'Dispute' && v === 'Open' ? 'red' : undefined}>{v}</Badge>
          </div>
        </div>
      ))}
    </div>
  );
}

export function BookingList() {
  const { state } = useStore();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [tab, setTab] = useState<BTab>((params.get('tab') as BTab) || 'All');
  const [q, setQ] = useState('');
  const [sup, setSup] = useState('All');
  const list = state.bookings
    .filter((b) => inTab(b, tab) && (sup === 'All' || b.supplierId === sup) && (b.id + companyName(state, b.contractorId) + companyName(state, b.supplierId) + listingName(state, b.listingId)).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.start.localeCompare(a.start));
  const supplierIds = [...new Set(state.bookings.map((b) => b.supplierId))];
  return (
    <>
      <PageHead
        title="Every rental on RigSetGo"
        text="Booking, payment, refund, payout and dispute are tracked separately, so you can see exactly where each rental stands."
        actions={
          <button
            className="btn btn-secondary"
            onClick={() =>
              downloadCsv('rigsetgo-bookings.csv', [
                ['Booking', 'Contractor', 'Supplier', 'Equipment', 'Start', 'End', 'Contractor pays', 'RigSetGo fee', 'Supplier share', 'Deposit', 'Booking', 'Payment', 'Refund', 'Payout', 'Dispute'],
                ...list.map((b) => {
                  const m = split(state, b);
                  return [b.id, companyName(state, b.contractorId), companyName(state, b.supplierId), listingName(state, b.listingId), b.start, b.end, m.total, m.fee, m.share, b.deposit, b.status, b.payment, b.refund, b.payout, b.dispute];
                }),
              ])
            }
          >
            <IconDownload size={18} /> Download CSV
          </button>
        }
      />
      <section className="card">
        <div className="row between wrap">
          <Tabs tabs={TABS} value={tab} onChange={setTab} counts={Object.fromEntries(TABS.map((t) => [t, state.bookings.filter((b) => inTab(b, t)).length]))} />
          <div className="row">
            <select className="select" value={sup} onChange={(e) => setSup(e.target.value)} aria-label="Filter by supplier" style={{ width: 220 }}>
              <option value="All">All suppliers</option>
              {supplierIds.map((id) => (
                <option key={id} value={id}>
                  {companyName(state, id)}
                </option>
              ))}
            </select>
            <SearchBox value={q} onChange={setQ} placeholder="Booking, company or machine" width={260} />
          </div>
        </div>
        {list.length === 0 ? (
          <Empty title="No bookings here" text="Try another tab, supplier or search." icon={<IconClipboardList size={28} />} />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Booking</th>
                  <th>Contractor → Supplier</th>
                  <th>Equipment</th>
                  <th>Dates</th>
                  <th>Contractor pays</th>
                  <th>Booking</th>
                  <th>Payment</th>
                  <th>Payout</th>
                </tr>
              </thead>
              <tbody>
                {list.map((b) => (
                  <tr key={b.id} className="click" onClick={() => nav(`/bookings/${b.id}`)}>
                    <td>
                      <div className="strong">{b.id}</div>
                      {(b.dispute === 'Open' || b.dispute === 'Under review') && <Badge tone="red">Dispute</Badge>}
                    </td>
                    <td className="small">
                      <div>{companyName(state, b.contractorId)}</div>
                      <div className="muted">→ {companyName(state, b.supplierId)}</div>
                    </td>
                    <td className="small">{listingName(state, b.listingId)}</td>
                    <td className="small">
                      {shortDate(b.start)} – {shortDate(b.end)}
                    </td>
                    <td className="strong">{money(split(state, b).total)}</td>
                    <td>
                      <Badge>{b.status}</Badge>
                    </td>
                    <td>
                      <Badge>{b.payment}</Badge>
                    </td>
                    <td>
                      <Badge>{b.payout}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function CancelModal({ b, onClose }: { b: Booking; onClose: () => void }) {
  const { state, update } = useStore();
  const m = split(state, b);
  const [choice, setChoice] = useState<'full' | 'part' | 'none'>(m.captured > 0 ? 'full' : 'none');
  const [amount, setAmount] = useState(String(m.captured));
  const [reason, setReason] = useState('');
  const [who, setWho] = useState('Contractor asked');
  const [err, setErr] = useState<Record<string, string>>({});
  const refund = choice === 'full' ? m.captured : choice === 'part' ? Number(amount) : 0;
  const overLimit = refund > ME.refundLimit;
  const submit = () => {
    const e: Record<string, string> = {};
    if (reason.trim().length < 3) e.reason = 'A reason is required.';
    if (choice === 'part' && (!(Number(amount) > 0) || Number(amount) > m.captured)) e.amount = `Enter an amount between $1 and ${money(m.captured)} (what was captured).`;
    setErr(e);
    if (Object.keys(e).length) return;
    const full = `${who}: ${reason.trim()}`;
    update(
      (s) => {
        const x = s.bookings.find((y) => y.id === b.id)!;
        x.status = 'Cancelled';
        x.cancelReason = full;
        x.timeline.push({ time: stamp(), text: `Cancelled by ${ME.name} (RigSetGo). ${full}` });
        s.jobs.filter((j) => j.bookingId === b.id && j.status === 'Scheduled').forEach((j) => (j.status = 'Done'));
        s.jobs = s.jobs.filter((j) => !(j.bookingId === b.id && j.status === 'Done' && !j.ticket));
        if (refund > 0) agentRefund(s, b.id, refund, full, ME.name, ME.refundLimit);
        if (x.payout === 'Scheduled' || x.payout === 'Not due') x.payout = 'Not due';
        const inv = s.invoices.find((i) => i.bookingId === b.id && i.status !== 'Paid');
        if (inv) s.invoices = s.invoices.filter((i) => i !== inv);
      },
      {
        history: `Cancelled ${b.id}${refund ? (overLimit ? ` and asked Finance to approve a refund of ${money(refund)}` : ` with a refund of ${money(refund)}`) : ' with no refund'}: ${full}`,
        area: 'Bookings',
        toast: refund ? (overLimit ? `Booking cancelled. The ${money(refund)} refund is waiting for ${ME.finance} (Finance).` : `Booking cancelled. ${money(refund)} refunded.`) : 'Booking cancelled',
        tone: 'warning',
        notify: { text: `${b.id} cancelled by RigSetGo`, link: `/bookings/${b.id}` },
      },
    );
    onClose();
  };
  return (
    <Modal
      title={`Cancel ${b.id}?`}
      sub="Both the contractor and the supplier are told by email right away. This cannot be undone."
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose}>
            Go back
          </button>
          <button className="btn btn-danger" onClick={submit}>
            Cancel booking{refund > 0 ? (overLimit ? ' and ask Finance to refund' : ` and refund ${money(refund)}`) : ''}
          </button>
        </>
      }
    >
      <Field label="Who asked for the cancellation?">
        <select className="select" value={who} onChange={(e) => setWho(e.target.value)}>
          {['Contractor asked', 'Supplier asked', 'RigSetGo decision', 'Machine not available', 'Payment problem'].map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      </Field>
      <Field label="Reason" error={err.reason}>
        <textarea className={`textarea ${err.reason ? 'invalid' : ''}`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Both sides will see this reason." />
      </Field>
      <div className="field">
        <label>Refund to the contractor</label>
        <div className="muted small">Captured so far: {money(m.captured)}. {b.payment === 'On credit' ? 'This booking is on company credit: the open invoice will be removed instead.' : ''}</div>
        {(['full', 'part', 'none'] as const).map((o) => (
          <label key={o} className="check">
            <input type="radio" checked={choice === o} disabled={o !== 'none' && m.captured === 0} onChange={() => setChoice(o)} /> {o === 'full' ? `Full refund (${money(m.captured)})` : o === 'part' ? 'Part refund' : 'No refund'}
          </label>
        ))}
      </div>
      {choice === 'part' && (
        <Field label="Refund amount ($)" error={err.amount}>
          <input className={`input ${err.amount ? 'invalid' : ''}`} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))} />
        </Field>
      )}
      {overLimit && <div className="banner warning small">Your refund limit is {money(ME.refundLimit)}. The booking is cancelled now and the {money(refund)} refund goes to {ME.finance} (Finance) for approval.</div>}
      {b.payout === 'Paid' && refund > 0 && <div className="banner info small">The supplier was already paid for this booking. The refund will be recovered from their next payout.</div>}
      <div className="banner info small">The deposit of {money(b.deposit)} is held separately and released in full when a booking is cancelled.</div>
    </Modal>
  );
}

export function NewCaseModal({ booking, companyId, onClose }: { booking?: Booking; companyId?: string; onClose: () => void }) {
  const { state, update } = useStore();
  const nav = useNavigate();
  const options = state.bookings.filter((b) => !companyId || b.contractorId === companyId || b.supplierId === companyId);
  const [bid, setBid] = useState(booking?.id ?? options[0]?.id ?? state.bookings[0].id);
  const [type, setType] = useState<Case['type']>('Late delivery');
  const [subject, setSubject] = useState('');
  const [text, setText] = useState('');
  const [priority, setPriority] = useState<Case['priority']>('Normal');
  const [err, setErr] = useState<Record<string, string>>({});
  const submit = () => {
    const e: Record<string, string> = {};
    if (subject.trim().length < 4) e.subject = 'Write a short subject.';
    if (text.trim().length < 4) e.text = 'Describe the problem.';
    setErr(e);
    if (Object.keys(e).length) return;
    const id = `CASE-${503 + state.cases.length}`;
    update(
      (s) => {
        s.cases.unshift({ id, bookingId: bid, type, subject: subject.trim(), raisedBy: 'RigSetGo', opened: stamp(), status: 'Assigned', assignee: ME.name, priority, evidence: [], messages: [{ from: ME.name, side: 'staff', text: text.trim(), time: stamp() }] });
        if (type === 'Dispute') {
          const b = s.bookings.find((x) => x.id === bid)!;
          b.dispute = 'Open';
        }
      },
      { history: `Opened ${id} on ${bid}: ${subject.trim()}`, area: 'Support', toast: `${id} opened` },
    );
    onClose();
    nav(`/support/${id}`);
  };
  return (
    <Modal
      title="Open a support case"
      sub="Opened by you for RigSetGo. The case is assigned to you, and both the contractor and the supplier can read your replies."
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={submit}>
            Open case
          </button>
        </>
      }
    >
      <Field label="Booking">
        <select className="select" value={bid} onChange={(e) => setBid(e.target.value)} disabled={!!booking}>
          {(options.length ? options : state.bookings).map((b) => (
            <option key={b.id} value={b.id}>
              {b.id} · {companyName(state, b.contractorId)} · {listingName(state, b.listingId)}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid g2" style={{ gap: 16 }}>
        <Field label="Type">
          <select className="select" value={type} onChange={(e) => setType(e.target.value as Case['type'])}>
            {['Late delivery', 'Breakdown', 'Wrong machine', 'Damage', 'Billing', 'Dispute'].map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </Field>
        <Field label="Priority">
          <select className="select" value={priority} onChange={(e) => setPriority(e.target.value as Case['priority'])}>
            <option>Normal</option>
            <option>High</option>
          </select>
        </Field>
      </div>
      <Field label="Subject" error={err.subject}>
        <input className={`input ${err.subject ? 'invalid' : ''}`} value={subject} onChange={(e) => setSubject(e.target.value)} />
      </Field>
      <Field label="What happened?" error={err.text}>
        <textarea className={`textarea ${err.text ? 'invalid' : ''}`} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
    </Modal>
  );
}

export function BookingDetail() {
  const { id } = useParams();
  const { state, update } = useStore();
  const nav = useNavigate();
  const [modal, setModal] = useState<'' | 'cancel' | 'case'>('');
  const [note, setNote] = useState('');
  const b = state.bookings.find((x) => x.id === id);
  if (!b) return <Empty title="Booking not found" action={<Link className="btn btn-secondary" to="/bookings">Back to bookings</Link>} />;
  const m = split(state, b);
  const jobs = state.jobs.filter((j) => j.bookingId === b.id);
  const cases = state.cases.filter((c) => c.bookingId === b.id);
  const payout = state.payouts.find((p) => p.bookings.includes(b.id));
  const review = state.reviews.find((r) => r.bookingId === b.id);
  const invoice = state.invoices.find((i) => i.bookingId === b.id);
  const canCancel = !['Completed', 'Cancelled', 'Returned'].includes(b.status);
  const fv = state.fees.find((f) => f.id === b.feeVersion);
  return (
    <>
      <button className="back" onClick={() => nav('/bookings')}>
        <IconArrowLeft size={16} /> All bookings
      </button>
      <div className="page-head">
        <div>
          <h2 style={{ fontSize: 24 }}>
            {b.id} · {listingName(state, b.listingId)}
          </h2>
          <p>
            <Link to={`/companies/${b.contractorId}`}>{companyName(state, b.contractorId)}</Link> rents from <Link to={`/companies/${b.supplierId}`}>{companyName(state, b.supplierId)}</Link> · {fmtDate(b.start)} – {fmtDate(b.end)} ({rentalDays(b.start, b.end)} days)
          </p>
        </div>
        <div className="row wrap">
          <button className="btn btn-secondary" onClick={() => setModal('case')}>
            <IconMessagePlus size={18} /> Open a case
          </button>
          {canCancel && (
            <button className="btn btn-danger" onClick={() => setModal('cancel')}>
              Cancel booking
            </button>
          )}
        </div>
      </div>
      <StatusRow b={b} />
      {state.refundRequests
        .filter((r) => r.bookingId === b.id && r.status === 'Waiting for approval')
        .map((r) => (
          <div key={r.id} className="banner warning">
            <IconInfoCircle size={20} />
            <div className="grow">
              <b>Refund of {money(r.amount)} waiting for {ME.finance} (Finance).</b> Asked by {r.by}: {r.reason}
            </div>
            <Link className="btn btn-sm btn-secondary" to="/payments?tab=Refund requests">
              See request
            </Link>
          </div>
        ))}
      {b.cancelReason && (
        <div className="banner danger">
          <IconInfoCircle size={20} />
          <div className="grow">
            <b>Cancelled.</b> {b.cancelReason}
          </div>
        </div>
      )}

      <div className="grid g-wide">
        <div className="col gap-24">
          <section className="card">
            <div className="card-head">
              <h3>How the money splits</h3>
              <span className="sub">
                Fee version {b.feeVersion} ({commissionRate(state, b)}% commission{fv ? `, from ${shortDate(fv.from)}` : ''})
              </span>
            </div>
            <div className="col gap-0">
              <Line label="Rental">{money(b.rental)}</Line>
              <Line label="Delivery and pickup">{money(b.delivery)}</Line>
              <Line label="Sales tax (collected for the state)">{money(b.tax)}</Line>
              <Line label="Contractor pays" strong>
                {money(m.total)}
              </Line>
              <Line label={`RigSetGo commission (${commissionRate(state, b)}%)`}>− {money(m.fee)}</Line>
              <Line label="Supplier share" strong>
                {money(m.share)}
              </Line>
              <Line label="Deposit (held apart, not revenue)">{money(b.deposit)}</Line>
              <Line label="Payment method">{b.method}</Line>
              <Line label="Captured">{money(m.captured)}</Line>
              {m.payment && m.payment.refunded > 0 && <Line label="Refunded">{money(m.payment.refunded)}</Line>}
            </div>
            <div className="row wrap gap-8">
              {m.payment && (
                <Link className="btn btn-sm btn-secondary" to={`/payments?id=${m.payment.id}`}>
                  Payment {m.payment.id}
                </Link>
              )}
              {payout && (
                <span className="chip">
                  Payout {payout.id} · {payout.status}
                </span>
              )}
              {invoice && (
                <span className="chip">
                  Invoice {invoice.id} · {invoice.status}
                </span>
              )}
            </div>
          </section>
          <section className="card">
            <div className="card-head">
              <h3>Timeline</h3>
            </div>
            <Timeline items={b.timeline} />
          </section>
          <section className="card">
            <div className="card-head">
              <h3>
                <IconLock size={16} style={{ verticalAlign: -2 }} /> Internal notes
              </h3>
              <span className="sub">Only RigSetGo staff see these</span>
            </div>
            {b.notes.length === 0 && <div className="muted small">No notes yet.</div>}
            {b.notes.map((n, i) => (
              <div key={i} className="note-box small">
                {n.text}
                <div className="tiny muted">{n.time}</div>
              </div>
            ))}
            <div className="row top">
              <textarea className="textarea grow" style={{ minHeight: 60 }} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note for the team" />
              <button
                className="btn btn-primary"
                disabled={note.trim().length < 2}
                onClick={() => {
                  update(
                    (s) => {
                      s.bookings.find((x) => x.id === b.id)!.notes.push({ time: `${ME.name} · ${stamp()}`, text: note.trim() });
                    },
                    { history: `Added an internal note on ${b.id}`, area: 'Bookings', toast: 'Note added' },
                  );
                  setNote('');
                }}
              >
                Add note
              </button>
            </div>
          </section>
        </div>
        <div className="col gap-24">
          <section className="card">
            <div className="card-head">
              <h3>Rental</h3>
            </div>
            <div className="col gap-0">
              <Line label="Unit">#{b.unit}</Line>
              <Line label="Jobsite">{b.jobsite}</Line>
              <Line label="Contractor">{companyName(state, b.contractorId)}</Line>
              <Line label="Supplier">{companyName(state, b.supplierId)}</Line>
            </div>
          </section>
          <section className="card">
            <div className="card-head">
              <h3>Deliveries and pickups</h3>
            </div>
            {jobs.length === 0 && <div className="muted small">No trips planned.</div>}
            {jobs.map((j) => (
              <Link key={j.id} to={`/deliveries/${j.id}`} className="row between" style={{ textDecoration: 'none', color: 'inherit' }}>
                <span className="small">
                  {j.type} · {j.window}
                </span>
                <Badge tone={j.late ? 'red' : undefined}>{j.late ? 'Running late' : j.status}</Badge>
              </Link>
            ))}
          </section>
          <section className="card">
            <div className="card-head">
              <h3>Support cases</h3>
            </div>
            {cases.length === 0 && <div className="muted small">No cases on this booking.</div>}
            {cases.map((c) => (
              <Link key={c.id} to={`/support/${c.id}`} className="row between" style={{ textDecoration: 'none', color: 'inherit' }}>
                <span className="small">
                  {c.id} · {c.subject}
                </span>
                <Badge>{c.status}</Badge>
              </Link>
            ))}
          </section>
          {review && (
            <section className="card">
              <div className="card-head">
                <h3>Review</h3>

              </div>
              <div className="small">
                {review.stars} / 5 · “{review.comment}”
              </div>
              <Badge>{review.status}</Badge>
            </section>
          )}
        </div>
      </div>
      {modal === 'cancel' && <CancelModal b={b} onClose={() => setModal('')} />}
      {modal === 'case' && <NewCaseModal booking={b} onClose={() => setModal('')} />}
    </>
  );
}

