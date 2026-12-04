import { useNavigate } from 'react-router-dom';
import { IconArrowRight, IconTruckDelivery, IconMessageCircle, IconAlertTriangle } from '@tabler/icons-react';
import { useStore } from '../store/store';
import { Badge, Empty, Progress } from '../components/ui';
import { Kpi } from '../components/kit';
import { ME } from '../data/seed';
import { companyName, fmtStamp, listingName, money } from '../data/utils';
import { lateJobs, myOpenCases, myWaitingRefunds, unassignedCases } from '../data/rules';
import type { Case } from '../data/types';

/** Who is waiting on whom: if the last public message is from a customer, the agent owes a reply. */
const waitingOnMe = (c: Case) => {
  const last = [...c.messages].reverse().find((m) => !m.internal);
  return c.status !== 'Waiting on customer' && (!last || last.side !== 'staff');
};

export default function Dashboard() {
  const { state } = useStore();
  const nav = useNavigate();
  const mine = [...myOpenCases(state)].sort((a, b) => (a.priority === b.priority ? a.opened.localeCompare(b.opened) : a.priority === 'High' ? -1 : 1));
  const queue = unassignedCases(state);
  const late = lateJobs(state);
  const refunds = myWaitingRefunds(state);
  const replyNeeded = mine.filter(waitingOnMe);
  const payIssues = state.payments.filter((p) => p.status === 'Failed' || p.status === 'Pending');
  const myActivity = state.history.filter((h) => h.who === ME.name).slice(0, 6);

  return (
    <>
      <div className="grid g4">
        <Kpi label="My open cases" value={mine.length} sub={`${replyNeeded.length} waiting for your reply`} warn={replyNeeded.length > 0} onClick={() => nav('/support')} />
        <Kpi label="New cases in the queue" value={queue.length} sub="Nobody has taken them yet" warn={queue.length > 0} onClick={() => nav('/support?tab=New')} />
        <Kpi label="Deliveries running late" value={late.length} sub="Contractors may call about these" warn={late.length > 0} onClick={() => nav('/deliveries')} />
        <Kpi label="My refunds waiting for Finance" value={refunds.length} sub={refunds.length ? money(refunds.reduce((a, r) => a + r.amount, 0)) : 'Nothing waiting'} onClick={() => nav('/payments?tab=Refund requests')} />
      </div>

      {queue.some((c) => c.priority === 'High') && (
        <div className="banner warning">
          <IconAlertTriangle size={20} />
          <div className="grow">
            <b>A high-priority case is waiting for someone.</b> {queue.find((c) => c.priority === 'High')!.subject} ({queue.find((c) => c.priority === 'High')!.raisedBy})
          </div>
          <button className="btn btn-sm btn-secondary" onClick={() => nav(`/support/${queue.find((c) => c.priority === 'High')!.id}`)}>
            Open case
          </button>
        </div>
      )}

      <div className="grid g-wide">
        <section className="card">
          <div className="card-head">
            <div>
              <h3>My cases</h3>
              <div className="sub">High priority first</div>
            </div>
            <button className="link" onClick={() => nav('/support')}>
              All my cases
            </button>
          </div>
          {mine.length === 0 ? (
            <Empty title="You have no open cases" text="Take a case from the queue on the right." icon={<IconMessageCircle size={28} />} />
          ) : (
            <div className="col gap-0">
              {mine.map((c) => {
                const b = state.bookings.find((x) => x.id === c.bookingId);
                const mineToReply = waitingOnMe(c);
                return (
                  <div key={c.id} className="qrow" style={{ cursor: 'pointer' }} onClick={() => nav(`/support/${c.id}`)}>
                    <span className={`n ${mineToReply ? '' : 'zero'}`} style={{ minWidth: 44 }}>
                      <IconMessageCircle size={18} />
                    </span>
                    <div className="grow">
                      <div className="row gap-8 wrap">
                        <b>{c.id}</b>
                        <Badge tone={c.type === 'Dispute' ? 'red' : 'grey'}>{c.type}</Badge>
                        {c.priority === 'High' && <Badge tone="red">High</Badge>}
                      </div>
                      <div className="small">{c.subject}</div>
                      <div className="tiny muted">
                        {c.raisedBy}
                        {b ? ` · ${b.id} · ${listingName(state, b.listingId)}` : ''}
                      </div>
                    </div>
                    <Badge tone={mineToReply ? 'orange' : 'grey'}>{mineToReply ? 'Your reply needed' : 'Waiting on customer'}</Badge>
                    <IconArrowRight size={18} color="var(--muted)" />
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <div className="col gap-24">
          <section className="card">
            <div className="card-head">
              <h3>New in the queue</h3>
              <button className="link" onClick={() => nav('/support?tab=New')}>
                See all
              </button>
            </div>
            {queue.length === 0 && <div className="muted small">No new cases. Nice work.</div>}
            {queue.map((c) => (
              <div key={c.id} className="doc-row click" style={{ cursor: 'pointer' }} onClick={() => nav(`/support/${c.id}`)}>
                <div className="row between">
                  <b className="small">{c.id}</b>
                  <Badge tone={c.priority === 'High' ? 'red' : 'grey'}>{c.priority}</Badge>
                </div>
                <div className="small">{c.subject}</div>
                <div className="tiny muted">
                  {c.raisedBy} · {fmtStamp(c.opened)}
                </div>
              </div>
            ))}
          </section>
          <section className="card">
            <div className="card-head">
              <h3>Running late</h3>
              <button className="link" onClick={() => nav('/deliveries')}>
                All trips
              </button>
            </div>
            {late.length === 0 && <div className="muted small">Every trip is on time.</div>}
            {late.map((j) => {
              const b = state.bookings.find((x) => x.id === j.bookingId)!;
              return (
                <div key={j.id} className="col gap-8 click" style={{ cursor: 'pointer' }} onClick={() => nav(`/deliveries/${j.id}`)}>
                  <div className="row gap-8">
                    <IconTruckDelivery size={18} color="var(--danger)" />
                    <b className="small">{listingName(state, b.listingId)}</b>
                  </div>
                  <div className="tiny muted">
                    {companyName(state, b.supplierId)} → {companyName(state, b.contractorId)} · {j.window}
                  </div>
                  <Progress value={j.progress} />
                  <div className="tiny" style={{ color: 'var(--danger)' }}>{j.late}</div>
                </div>
              );
            })}
          </section>
        </div>
      </div>

      <div className="grid g2">
        <section className="card">
          <div className="card-head">
            <div>
              <h3>Payments contractors may ask about</h3>
              <div className="sub">Failed cards and bank transfers not yet arrived</div>
            </div>
            <button className="link" onClick={() => nav('/payments')}>
              Payments
            </button>
          </div>
          {payIssues.length === 0 && <div className="muted small">No payment problems.</div>}
          {payIssues.map((p) => (
            <div key={p.id} className="row between" style={{ cursor: 'pointer' }} onClick={() => nav(`/payments?id=${p.id}`)}>
              <div>
                <div className="small strong">
                  {p.bookingId} · {companyName(state, p.companyId)}
                </div>
                <div className="tiny muted">{p.status === 'Failed' ? p.failReason : `Bank transfer through ${p.provider}`}</div>
              </div>
              <div className="row gap-8">
                <b className="small">{money(p.amount)}</b>
                <Badge>{p.status}</Badge>
              </div>
            </div>
          ))}
        </section>
        <section className="card">
          <div className="card-head">
            <h3>My recent activity</h3>
          </div>
          {myActivity.length === 0 && <div className="muted small">Nothing yet today.</div>}
          {myActivity.map((h) => (
            <div key={h.id} className="row top">
              <Badge tone="grey">{h.area}</Badge>
              <div>
                <div className="small">{h.text}</div>
                <div className="tiny muted">{fmtStamp(h.time)}</div>
              </div>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
