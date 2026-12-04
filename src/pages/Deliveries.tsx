import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { IconArrowLeft, IconTruckDelivery, IconMessagePlus, IconSend, IconCheck, IconX, IconAlertTriangle } from '@tabler/icons-react';
import { useStore } from '../store/store';
import { Badge, Empty, Field, Modal, Progress, Tabs } from '../components/ui';
import { Kpi, Line, PageHead, SearchBox } from '../components/kit';
import { RouteMap } from '../components/charts';
import type { Job } from '../data/types';
import { ME } from '../data/seed';
import { companyName, listingName } from '../data/utils';
import { lateJobs } from '../data/rules';
import { stamp } from '../data/actions';
import { NewCaseModal } from './Bookings';

type DTab = 'On the road' | 'Running late' | 'Scheduled' | 'Completed' | 'All';
const TABS: DTab[] = ['On the road', 'Running late', 'Scheduled', 'Completed', 'All'];
const inTab = (j: Job, t: DTab) => (t === 'All' ? true : t === 'On the road' ? j.status === 'On the way' : t === 'Running late' ? !!j.late && j.status !== 'Done' : t === 'Scheduled' ? j.status === 'Scheduled' : j.status === 'Done');

export function DeliveryList() {
  const { state } = useStore();
  const nav = useNavigate();
  const [tab, setTab] = useState<DTab>(lateJobs(state).length ? 'Running late' : 'On the road');
  const [q, setQ] = useState('');
  const list = state.jobs.filter((j) => {
    const b = state.bookings.find((x) => x.id === j.bookingId)!;
    return inTab(j, tab) && (j.id + b.id + companyName(state, b.supplierId) + companyName(state, b.contractorId) + j.driver).toLowerCase().includes(q.toLowerCase());
  });
  return (
    <>
      <PageHead title="Deliveries and pickups across all suppliers" text="Suppliers plan their own trips and drivers. Here you watch them, spot late trips early and step in when a contractor is waiting." />
      <div className="grid g4">
        <Kpi label="On the road now" value={state.jobs.filter((j) => j.status === 'On the way').length} onClick={() => setTab('On the road')} />
        <Kpi label="Running late" value={lateJobs(state).length} warn={lateJobs(state).length > 0} onClick={() => setTab('Running late')} />
        <Kpi label="Still to start today" value={state.jobs.filter((j) => j.status === 'Scheduled').length} onClick={() => setTab('Scheduled')} />
        <Kpi label="Done with a signed ticket" value={state.jobs.filter((j) => j.ticket).length} onClick={() => setTab('Completed')} />
      </div>
      <section className="card">
        <div className="row between wrap">
          <Tabs tabs={TABS} value={tab} onChange={setTab} counts={Object.fromEntries(TABS.map((t) => [t, state.jobs.filter((j) => inTab(j, t)).length]))} />
          <SearchBox value={q} onChange={setQ} placeholder="Booking, company or driver" />
        </div>
        {list.length === 0 ? (
          <Empty title="No trips here" text="Try another tab." icon={<IconTruckDelivery size={28} />} />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Trip</th>
                  <th>Supplier → Contractor</th>
                  <th>Equipment</th>
                  <th>Window</th>
                  <th>Driver</th>
                  <th>Progress</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {list.map((j) => {
                  const b = state.bookings.find((x) => x.id === j.bookingId)!;
                  return (
                    <tr key={j.id} className="click" onClick={() => nav(`/deliveries/${j.id}`)}>
                      <td>
                        <div className="strong">
                          {j.type} · {j.id}
                        </div>
                        <div className="tiny muted">{b.id}</div>
                      </td>
                      <td className="small">
                        <div>{companyName(state, b.supplierId)}</div>
                        <div className="muted">→ {companyName(state, b.contractorId)}</div>
                      </td>
                      <td className="small">{listingName(state, b.listingId)}</td>
                      <td className="small">{j.window}</td>
                      <td className="small">{j.driver}</td>
                      <td style={{ width: 140 }}>
                        <Progress value={j.progress} />
                      </td>
                      <td>
                        {j.late && j.status !== 'Done' ? <Badge tone="red">Running late</Badge> : <Badge>{j.status}</Badge>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

export function DeliveryDetail() {
  const { id } = useParams();
  const { state, update } = useStore();
  const nav = useNavigate();
  const j = state.jobs.find((x) => x.id === id);
  const [live, setLive] = useState(j?.progress ?? 0);
  const [modal, setModal] = useState<'' | 'message' | 'case'>('');
  const [to, setTo] = useState('Supplier');
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!j || j.status !== 'On the way') return;
    const t = setInterval(() => setLive((p) => Math.min(95, p + 1)), 1500);
    return () => clearInterval(t);
  }, [j]);
  if (!j) return <Empty title="Trip not found" action={<Link className="btn btn-secondary" to="/deliveries">Back to deliveries</Link>} />;
  const b = state.bookings.find((x) => x.id === j.bookingId)!;
  const minutes = Math.max(4, Math.round((100 - live) * 0.7));
  return (
    <>
      <button className="back" onClick={() => nav('/deliveries')}>
        <IconArrowLeft size={16} /> All trips
      </button>
      <div className="page-head">
        <div>
          <h2 style={{ fontSize: 24 }}>
            {j.type} · {listingName(state, b.listingId)}
          </h2>
          <p>
            <Link to={`/bookings/${b.id}`}>{b.id}</Link> · {companyName(state, b.supplierId)} → {companyName(state, b.contractorId)} · {j.window}
          </p>
        </div>
        <div className="row wrap">
          <button className="btn btn-secondary" onClick={() => setModal('message')}>
            <IconSend size={18} /> Send a message
          </button>
          <button className="btn btn-primary" onClick={() => setModal('case')}>
            <IconMessagePlus size={18} /> Open a case
          </button>
        </div>
      </div>
      {j.late && j.status !== 'Done' && (
        <div className="banner danger">
          <IconAlertTriangle size={20} />
          <div className="grow">
            <b>Running late.</b> {j.late}. The contractor has been told by the supplier.
          </div>
        </div>
      )}
      <div className="grid g-wide">
        <section className="card">
          <div className="card-head">
            <h3>{j.status === 'On the way' ? 'Live location' : j.status === 'Done' ? 'Trip finished' : 'Not started yet'}</h3>
            {j.status === 'On the way' ? <Badge tone="navy">About {minutes} min away</Badge> : <Badge>{j.status}</Badge>}
          </div>
          <RouteMap progress={j.status === 'Done' ? 100 : j.status === 'Scheduled' ? 0 : live} label={j.status === 'On the way' ? `${j.driver} · ${Math.round(live)}%` : undefined} height={320} />
          <div className="tiny muted">Location is simulated in this design. The GPS method (driver phone or machine tracker) is still to be confirmed with the client.</div>
        </section>
        <div className="col gap-24">
          <section className="card">
            <div className="card-head">
              <h3>Trip</h3>
            </div>
            <div className="col gap-0">
              <Line label="Driver">{j.driver}</Line>
              <Line label="Window">{j.window}</Line>
              <Line label="Jobsite">{b.jobsite}</Line>
              <Line label="Unit">#{b.unit}</Line>
            </div>
          </section>
          <section className="card">
            <div className="card-head">
              <h3>{j.type === 'Delivery' ? 'Delivery ticket' : 'Return ticket'}</h3>
            </div>
            {!j.ticket ? (
              <div className="muted small">The ticket is filled in by the supplier when the machine is handed over.</div>
            ) : (
              <div className="col gap-0">
                <Line label="Photos">{j.ticket.photos}</Line>
                <Line label="Fuel">{j.ticket.fuel}</Line>
                <Line label="Hour meter">{j.ticket.meter.toLocaleString('en-US')}</Line>
                <Line label="Machine number matches">{j.ticket.idMatches ? <IconCheck size={16} color="var(--success)" /> : <IconX size={16} color="var(--danger)" />}</Line>
                <Line label="Signed by">{j.ticket.signedBy}</Line>
                {j.ticket.note && <div className="note-box small" style={{ marginTop: 10 }}>{j.ticket.note}</div>}
              </div>
            )}
          </section>
        </div>
      </div>
      {modal === 'case' && <NewCaseModal booking={b} onClose={() => setModal('')} />}
      {modal === 'message' && (
        <Modal
          title="Send a message about this trip"
          sub="Sent by email and in-app. Saved in the booking timeline."
          onClose={() => setModal('')}
          footer={
            <>
              <button className="btn btn-secondary" onClick={() => setModal('')}>
                Cancel
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  if (text.trim().length < 3) return setErr('Write a message.');
                  const who = to === 'Supplier' ? companyName(state, b.supplierId) : companyName(state, b.contractorId);
                  update(
                    (s) => {
                      s.bookings.find((x) => x.id === b.id)!.timeline.push({ time: stamp(), text: `Message from ${ME.name} (RigSetGo) to ${who}: ${text.trim()}` });
                    },
                    { history: `Sent a message to ${who} about ${j.id}`, area: 'Deliveries', toast: `Message sent to ${who}` },
                  );
                  setText('');
                  setErr('');
                  setModal('');
                }}
              >
                Send message
              </button>
            </>
          }
        >
          <Field label="Send to">
            <select className="select" value={to} onChange={(e) => setTo(e.target.value)}>
              <option value="Supplier">{companyName(state, b.supplierId)} (supplier)</option>
              <option value="Contractor">{companyName(state, b.contractorId)} (contractor)</option>
            </select>
          </Field>
          <Field label="Message" error={err}>
            <textarea className={`textarea ${err ? 'invalid' : ''}`} value={text} onChange={(e) => setText(e.target.value)} placeholder="For example: Please call the site lead with a new arrival time." />
          </Field>
        </Modal>
      )}
    </>
  );
}
