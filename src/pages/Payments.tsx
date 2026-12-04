import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { IconCreditCard, IconDownload, IconAlertTriangle } from '@tabler/icons-react';
import { useStore } from '../store/store';
import { Badge, ConfirmDialog, Empty, Field, Modal, ReasonDialog, Tabs } from '../components/ui';
import { Kpi, Line, PageHead, SearchBox } from '../components/kit';
import type { Payment } from '../data/types';
import { ME } from '../data/seed';
import { companyName, fmtDate, fmtStamp, money, shortDate } from '../data/utils';
import { downloadCsv } from '../data/rules';
import { agentRefund, decideRefundRequest, stamp } from '../data/actions';

type PTab = 'Needs attention' | 'Bank transfer pending' | 'Failed' | 'Refunded' | 'Refund requests' | 'All';
const TABS: PTab[] = ['Needs attention', 'Bank transfer pending', 'Failed', 'Refunded', 'Refund requests', 'All'];
const inTab = (p: Payment, t: PTab) =>
  t === 'All' ? true : t === 'Needs attention' ? (p.status === 'Pending' || p.status === 'Failed') && !p.exception : t === 'Bank transfer pending' ? p.status === 'Pending' : t === 'Failed' ? p.status === 'Failed' : p.status === 'Refunded' || p.status === 'Partly refunded';

function RefundModal({ p, onClose }: { p: Payment; onClose: () => void }) {
  const { update } = useStore();
  const left = p.amount - p.refunded;
  const [amount, setAmount] = useState(String(left));
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<Record<string, string>>({});
  const submit = () => {
    const a = Number(amount);
    const e: Record<string, string> = {};
    if (!(a > 0)) e.amount = 'Enter an amount.';
    else if (a > left) e.amount = `You can refund at most ${money(left)}, the amount captured and not yet refunded.`;
    if (reason.trim().length < 3) e.reason = 'A reason is required.';
    setErr(e);
    if (Object.keys(e).length) return;
    const over = a > ME.refundLimit;
    update((s) => { agentRefund(s, p.bookingId, a, reason.trim(), ME.name, ME.refundLimit); }, {
      history: over ? `Asked Finance to approve a refund of ${money(a)} on ${p.id} (${p.bookingId}): ${reason.trim()}` : `Refunded ${money(a)} on ${p.id} (${p.bookingId}): ${reason.trim()}`,
      area: 'Payments',
      toast: over ? `Sent to ${ME.finance} (Finance) for approval` : `${money(a)} refunded through ${p.provider}`,
      tone: over ? 'info' : 'success',
      notify: over ? undefined : { text: `Refund of ${money(a)} sent on ${p.bookingId}`, link: `/payments?id=${p.id}` },
    });
    onClose();
  };
  return (
    <Modal
      title={`Refund ${p.id}`}
      sub={`Back to the contractor’s ${p.method === 'ACH' ? 'bank account' : 'card'} through ${p.provider}. Banks take 5 to 10 working days.`}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose}>
            Go back
          </button>
          <button className="btn btn-primary" onClick={submit}>
            {Number(amount) > ME.refundLimit ? 'Send to Finance for approval' : 'Send refund'}
          </button>
        </>
      }
    >
      <Line label="Captured">{money(p.amount)}</Line>
      <Line label="Already refunded">{money(p.refunded)}</Line>
      <Line label="Can still be refunded" strong>
        {money(left)}
      </Line>
      <Field label="Refund amount ($)" error={err.amount}>
        <input className={`input ${err.amount ? 'invalid' : ''}`} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))} />
      </Field>
      <Field label="Reason" error={err.reason}>
        <textarea className={`textarea ${err.reason ? 'invalid' : ''}`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="The contractor will see this reason." />
      </Field>
      {Number(amount) > ME.refundLimit ? (
        <div className="banner warning small">This is more than your limit of {money(ME.refundLimit)}. It will go to {ME.finance} (Finance) for approval. The contractor is told once it is approved.</div>
      ) : (
        <div className="banner info small">You can refund up to {money(ME.refundLimit)} yourself. If the supplier was already paid, the amount is taken from their next payout.</div>
      )}
    </Modal>
  );
}

export default function Payments() {
  const { state, update } = useStore();
  const [params] = useSearchParams();
  const [tab, setTab] = useState<PTab>((params.get('id') ? 'All' : (params.get('tab') as PTab)) || 'Needs attention');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(params.get('id') ?? '');
  const [act, setAct] = useState<{ type: '' | 'confirm' | 'retry' | 'exception' | 'refund'; p?: Payment }>({ type: '' });
  const list = state.payments.filter((p) => inTab(p, tab) && (p.id + p.bookingId + companyName(state, p.companyId) + p.provider).toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.date.localeCompare(a.date));
  const nov = state.payments.filter((p) => p.date.startsWith('2026-11'));
  const detail = state.payments.find((p) => p.id === open);
  const [req, setReq] = useState<{ type: '' | 'approve' | 'decline' | 'withdraw'; id?: string }>({ type: '' });
  const reqItem = state.refundRequests.find((r) => r.id === req.id);

  const markPaid = (p: Payment, how: string) =>
    update(
      (s) => {
        const x = s.payments.find((y) => y.id === p.id)!;
        x.status = 'Paid';
        x.failReason = undefined;
        x.exception = undefined;
        x.date = '2026-11-20';
        const b = s.bookings.find((y) => y.id === p.bookingId)!;
        b.payment = 'Paid';
        if (b.status === 'Pending payment') b.status = 'Confirmed';
        b.timeline.push({ time: stamp(), text: `${how}. Booking confirmed` });
      },
      { history: `${p.id} (${p.bookingId}): ${how}`, area: 'Payments', toast: `${p.bookingId} is paid and confirmed`, notify: { text: `${p.bookingId} payment received`, link: `/bookings/${p.bookingId}` } },
    );

  const actions = (p: Payment) => (
    <div className="row gap-8" style={{ justifyContent: 'flex-end' }}>
      {p.status === 'Pending' && (
        <button className="btn btn-sm btn-primary" onClick={() => setAct({ type: 'confirm', p })}>
          Demo: bank confirms
        </button>
      )}
      {p.status === 'Failed' && (
        <button className="btn btn-sm btn-primary" onClick={() => setAct({ type: 'retry', p })}>
          Retry payment
        </button>
      )}
      {(p.status === 'Paid' || p.status === 'Partly refunded') && !state.refundRequests.some((r) => r.bookingId === p.bookingId && r.status === 'Waiting for approval') && (
        <button className="btn btn-sm btn-secondary" onClick={() => setAct({ type: 'refund', p })}>
          Refund
        </button>
      )}
    </div>
  );

  return (
    <>
      <PageHead
        title="Money in from contractors"
        text="Look up what a contractor paid, retry a failed card and send refunds. You can refund up to $500 yourself; larger refunds go to Finance for approval."
        actions={
          <button className="btn btn-secondary" onClick={() => downloadCsv('rigsetgo-payments.csv', [['Payment', 'Booking', 'Contractor', 'Method', 'Provider', 'Amount', 'Refunded', 'Date', 'Status'], ...list.map((p) => [p.id, p.bookingId, companyName(state, p.companyId), p.method, p.provider, p.amount, p.refunded, p.date, p.status])])}>
            <IconDownload size={18} /> Download CSV
          </button>
        }
      />
      <div className="grid g4">
        <Kpi label="Captured in November" value={money(nov.filter((p) => p.status !== 'Failed' && p.status !== 'Pending').reduce((a, p) => a + p.amount, 0))} />
        <Kpi label="Refunded in November" value={money(nov.reduce((a, p) => a + p.refunded, 0))} />
        <Kpi label="Bank transfers pending" value={money(state.payments.filter((p) => p.status === 'Pending').reduce((a, p) => a + p.amount, 0))} sub={`${state.payments.filter((p) => p.status === 'Pending').length} payments`} onClick={() => setTab('Bank transfer pending')} />
        <Kpi label="Failed payments" value={state.payments.filter((p) => p.status === 'Failed').length} warn={state.payments.some((p) => p.status === 'Failed' && !p.exception)} onClick={() => setTab('Failed')} />
      </div>
      <section className="card">
        <div className="row between wrap">
          <Tabs tabs={TABS} value={tab} onChange={setTab} counts={Object.fromEntries(TABS.map((t) => [t, t === 'Refund requests' ? state.refundRequests.filter((r) => r.status === 'Waiting for approval').length : state.payments.filter((p) => inTab(p, t)).length]))} />
          {tab !== 'Refund requests' && <SearchBox value={q} onChange={setQ} placeholder="Payment, booking or contractor" />}
        </div>
        {tab === 'Refund requests' ? (
          state.refundRequests.length === 0 ? (
            <Empty title="No refund requests" text="Refunds over your limit show up here while Finance decides." icon={<IconCreditCard size={28} />} />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Request</th>
                    <th>Booking</th>
                    <th>Amount</th>
                    <th>Why</th>
                    <th>Asked by</th>
                    <th>Status (Finance decides)</th>
                  </tr>
                </thead>
                <tbody>
                  {state.refundRequests.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <div className="strong">{r.id}</div>
                        <div className="tiny muted" style={{ whiteSpace: 'nowrap' }}>{fmtStamp(r.at)}</div>
                      </td>
                      <td className="small" style={{ whiteSpace: 'nowrap' }}>
                        <Link to={`/bookings/${r.bookingId}`}>{r.bookingId}</Link>
                        {r.caseId && (
                          <div className="tiny">
                            <Link to={`/support/${r.caseId}`}>{r.caseId}</Link>
                          </div>
                        )}
                      </td>
                      <td className="strong">{money(r.amount)}</td>
                      <td className="small" style={{ minWidth: 220 }}>{r.reason}</td>
                      <td className="small" style={{ whiteSpace: 'nowrap' }}>{r.by === ME.name ? 'You' : r.by}</td>
                      <td style={{ minWidth: 250 }}>
                        <Badge tone={r.status === 'Waiting for approval' ? 'orange' : r.status === 'Approved' ? 'green' : 'red'}>{r.status}</Badge>
                        {r.decidedBy && <div className="tiny muted">{r.decidedBy}: {r.note}</div>}
                        {r.status === 'Waiting for approval' && r.by === ME.name && (
                          <div className="col gap-8" style={{ marginTop: 8, alignItems: 'flex-start' }}>
                            <div className="row gap-8" style={{ flexWrap: 'nowrap' }}>
                              <button className="btn btn-sm btn-secondary" onClick={() => setReq({ type: 'decline', id: r.id })}>
                                Demo: declines
                              </button>
                              <button className="btn btn-sm btn-primary" onClick={() => setReq({ type: 'approve', id: r.id })}>
                                Demo: approves
                              </button>
                            </div>
                            <button className="link small" onClick={() => setReq({ type: 'withdraw', id: r.id })}>
                              Withdraw my request
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : list.length === 0 ? (
          <Empty title={tab === 'Needs attention' ? 'No payment problems' : 'No payments here'} text="Try another tab." icon={<IconCreditCard size={28} />} />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Payment</th>
                  <th>Contractor</th>
                  <th>Method</th>
                  <th>Amount</th>
                  <th>Refunded</th>
                  <th>Date</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <button className="link strong" onClick={() => setOpen(p.id)}>
                        {p.id}
                      </button>
                      <div className="tiny muted">
                        <Link to={`/bookings/${p.bookingId}`}>{p.bookingId}</Link>
                      </div>
                    </td>
                    <td className="small">{companyName(state, p.companyId)}</td>
                    <td className="small">
                      {p.method === 'ACH' ? 'Bank transfer' : 'Card'} · {p.provider}
                    </td>
                    <td className="strong">{money(p.amount)}</td>
                    <td className="small">{p.refunded ? money(p.refunded) : '—'}</td>
                    <td className="small">{shortDate(p.date)}</td>
                    <td>
                      <Badge>{p.status}</Badge>
                      {p.failReason && <div className="tiny" style={{ color: 'var(--danger)' }}>{p.failReason}</div>}
                      {p.exception && <div className="tiny muted">Exception: {p.exception}</div>}
                    </td>
                    <td>{actions(p)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {detail && (
        <Modal title={`Payment ${detail.id}`} sub={`${companyName(state, detail.companyId)} · booking ${detail.bookingId}`} onClose={() => setOpen('')} footer={<button className="btn btn-secondary" onClick={() => setOpen('')}>Close</button>}>
          <Line label="Status">
            <Badge>{detail.status}</Badge>
          </Line>
          <Line label="Method">{detail.method === 'ACH' ? 'Bank transfer (ACH)' : 'Card'}</Line>
          <Line label="Provider">{detail.provider}</Line>
          <Line label="Amount">{money(detail.amount)}</Line>
          <Line label="Refunded">{money(detail.refunded)}</Line>
          <Line label="Date">{fmtDate(detail.date)}</Line>
          {detail.failReason && (
            <div className="banner danger small">
              <IconAlertTriangle size={16} /> {detail.failReason}
            </div>
          )}
          {actions(detail)}
        </Modal>
      )}
      {act.type === 'confirm' && act.p && (
        <ConfirmDialog
          title="Demo: the bank confirms this transfer"
          text={`In the live platform ${act.p.provider} tells us automatically when the money arrives. The booking ${act.p.bookingId} becomes confirmed.`}
          confirmLabel="Bank confirms payment"
          onConfirm={() => markPaid(act.p!, `Bank transfer received through ${act.p!.provider}`)}
          onClose={() => setAct({ type: '' })}
        />
      )}
      {act.type === 'retry' && act.p && (
        <ConfirmDialog
          title="Try this payment again?"
          text={`We will charge the contractor’s card on file again through ${act.p.provider}. In this demo the second try works.`}
          confirmLabel="Retry payment"
          onConfirm={() => markPaid(act.p!, `Payment retried by ${ME.name} and accepted`)}
          onClose={() => setAct({ type: '' })}
        />
      )}
      {act.type === 'exception' && act.p && (
        <ReasonDialog
          title="Mark this payment as an exception?"
          text="Use this when the problem is being handled outside the normal steps (for example the contractor will pay another way). It leaves the attention list."
          label="What is happening?"
          confirmLabel="Mark as exception"
          onConfirm={(r) =>
            update(
              (s) => {
                s.payments.find((y) => y.id === act.p!.id)!.exception = r;
              },
              { history: `Marked ${act.p!.id} as an exception: ${r}`, area: 'Payments', toast: 'Marked as an exception', tone: 'info' },
            )
          }
          onClose={() => setAct({ type: '' })}
        />
      )}
      {act.type === 'refund' && act.p && <RefundModal p={act.p} onClose={() => setAct({ type: '' })} />}
      {req.type === 'approve' && reqItem && (
        <ConfirmDialog
          title={`Demo: ${ME.finance} approves ${reqItem.id}`}
          text={`In the live platform Finance approves this in their own portal. ${money(reqItem.amount)} is then refunded to the contractor.`}
          confirmLabel="Finance approves"
          onConfirm={() => update((s) => decideRefundRequest(s, reqItem.id, true, ME.finance, 'Approved.'), { history: `${reqItem.id}: refund of ${money(reqItem.amount)} approved by ${ME.finance}`, area: 'Payments', toast: `${ME.finance} approved. ${money(reqItem.amount)} refunded.`, notify: { text: `${ME.finance} approved your refund request ${reqItem.id}`, link: '/payments?tab=Refund requests' } })}
          onClose={() => setReq({ type: '' })}
        />
      )}
      {req.type === 'decline' && reqItem && (
        <ReasonDialog
          title={`Demo: ${ME.finance} declines ${reqItem.id}`}
          text="In the live platform Finance declines in their own portal and gives a reason."
          label="Finance's reason"
          confirmLabel="Finance declines"
          onConfirm={(r) => update((s) => decideRefundRequest(s, reqItem.id, false, ME.finance, r), { history: `${reqItem.id}: refund declined by ${ME.finance}: ${r}`, area: 'Payments', toast: 'Finance declined the refund', tone: 'warning', notify: { text: `${ME.finance} declined your refund request ${reqItem.id}`, link: '/payments?tab=Refund requests' } })}
          onClose={() => setReq({ type: '' })}
        />
      )}
      {req.type === 'withdraw' && reqItem && (
        <ConfirmDialog
          title={`Withdraw ${reqItem.id}?`}
          text="Finance will no longer see this request. No money is refunded."
          confirmLabel="Withdraw request"
          danger
          onConfirm={() =>
            update(
              (s) => {
                s.refundRequests = s.refundRequests.filter((r) => r.id !== reqItem.id);
                const b = s.bookings.find((x) => x.id === reqItem.bookingId)!;
                b.refund = s.payments.some((p) => p.bookingId === b.id && p.refunded > 0) ? 'Refunded' : 'None';
                b.timeline.push({ time: stamp(), text: `Refund request ${reqItem.id} withdrawn by ${ME.name}` });
              },
              { history: `Withdrew refund request ${reqItem.id}`, area: 'Payments', toast: 'Request withdrawn', tone: 'info' },
            )
          }
          onClose={() => setReq({ type: '' })}
        />
      )}
    </>
  );
}
