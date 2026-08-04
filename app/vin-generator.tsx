"use client";

import { useMemo, useState } from "react";

type Role = "employee" | "manager" | "administrator";
type Status = "pending" | "returned" | "approved" | "rejected";
type Batch = {
  id: string;
  model: string;
  year: string;
  plant: string;
  quantity: number;
  trailerType: string;
  shippingWeight: string;
  gvwr: string;
  notes: string;
  status: Status;
  submittedBy: string;
  submittedAt: string;
  managerComment?: string;
  vins?: string[];
  certificate?: {
    date: string;
    invoice: string;
    dealer: string;
    address1: string;
    address2: string;
    completedAt: string;
  };
  audit: { at: string; action: string }[];
};

const STORAGE_KEY = "speedwagon-vin-workflow-v1";
const modelDescriptors: Record<string, string> = {
  "5510": "1U141",
  "6010": "1U141",
  "6012": "1U161",
  "7014": "1U181",
};
const yearCodes: Record<string, string> = {
  "2025": "S", "2026": "T", "2027": "V", "2028": "W", "2029": "X",
  "2030": "Y", "2031": "1", "2032": "2", "2033": "3", "2034": "4",
  "2035": "5", "2036": "6", "2037": "7", "2038": "8", "2039": "9",
};
const plants: Record<string, string> = { Minnesota: "H", Texas: "T", Arizona: "A" };
const transliteration: Record<string, number> = {
  A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2,
  L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6,
  X: 7, Y: 8, Z: 9,
};
const weights = [8, 7, 6, 5, 4, 3, 2, 0, 10, 9, 8, 7, 6, 5, 4, 3, 2];

function id() {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function checkDigit(vin: string) {
  const total = [...vin].reduce((sum, char, index) => {
    const value = /\d/.test(char) ? Number(char) : transliteration[char] ?? 0;
    return sum + value * weights[index];
  }, 0);
  const remainder = total % 11;
  return remainder === 10 ? "X" : String(remainder);
}

function makeVin(model: string, year: string, plant: string, sequence: number) {
  const serial = String(sequence).padStart(3, "0");
  const base = `4S9${modelDescriptors[model]}0${yearCodes[year]}${plants[plant]}662${serial}`;
  return `${base.slice(0, 8)}${checkDigit(base)}${base.slice(9)}`;
}

function niceDate(value: string) {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" })
    .format(new Date(`${value.slice(0, 10)}T12:00:00`));
}

export default function VinGenerator() {
  const [role, setRole] = useState<Role>("employee");
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [batches, setBatches] = useState<Batch[]>(() => {
    if (typeof window === "undefined") return [];
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) return [];
    try { return JSON.parse(saved) as Batch[]; }
    catch { window.localStorage.removeItem(STORAGE_KEY); return []; }
  });
  const [activeId, setActiveId] = useState("");
  const [printMode, setPrintMode] = useState<"certificate" | "tags">("certificate");
  const [notice, setNotice] = useState("");
  const [managerComment, setManagerComment] = useState("");
  const [form, setForm] = useState({
    model: "5510", year: "2026", plant: "Minnesota", quantity: "5",
    trailerType: "Utility Trailer", shippingWeight: "1,450", gvwr: "7,000", notes: "",
  });
  const [certificate, setCertificate] = useState({
    date: today(), invoice: "", dealer: "", address1: "", address2: "",
  });

  const active = batches.find((batch) => batch.id === activeId);
  const pending = batches.filter((batch) => batch.status === "pending");

  function save(next: Batch[]) {
    setBatches(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }

  function announce(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3500);
  }

  function submitBatch(event: React.FormEvent) {
    event.preventDefault();
    const quantity = Math.min(25, Math.max(1, Number(form.quantity)));
    const batch: Batch = {
      id: id(), ...form, quantity, status: "pending",
      submittedBy: "Demo Employee", submittedAt: new Date().toISOString(),
      audit: [{ at: new Date().toISOString(), action: "Submitted for manager approval" }],
    };
    save([batch, ...batches]);
    setActiveId(batch.id);
    announce(`Batch of ${quantity} trailers submitted to the manager queue.`);
  }

  function updateBatch(batchId: string, update: Partial<Batch>, auditAction: string) {
    save(batches.map((batch) => batch.id === batchId ? {
      ...batch, ...update,
      audit: [...batch.audit, { at: new Date().toISOString(), action: auditAction }],
    } : batch));
  }

  function approve(batch: Batch) {
    const priorForYear = batches
      .filter((item) => item.status === "approved" && item.year === batch.year)
      .reduce((sum, item) => sum + (item.vins?.length ?? 0), 0);
    if (priorForYear + batch.quantity > 999) {
      announce("This batch would exceed the 999 VIN limit for that model year.");
      return;
    }
    const vins = Array.from({ length: batch.quantity }, (_, index) =>
      makeVin(batch.model, batch.year, batch.plant, priorForYear + index + 1));
    updateBatch(batch.id, { status: "approved", vins, managerComment: managerComment || undefined },
      `Approved entire batch; ${vins.length} VINs generated`);
    setManagerComment("");
    announce("Batch approved. VINs, tags, and certificate task are ready.");
  }

  function returnBatch(batch: Batch) {
    if (!managerComment.trim()) {
      announce("A manager comment is required when returning a batch.");
      return;
    }
    updateBatch(batch.id, { status: "returned", managerComment },
      `Returned for corrections: ${managerComment}`);
    setManagerComment("");
    announce("Batch returned to the employee for corrections.");
  }

  function resubmit(batch: Batch) {
    updateBatch(batch.id, { status: "pending" }, "Corrected and resubmitted for approval");
    announce("Batch resubmitted to the shared manager queue.");
  }

  function openCertificate(batch: Batch) {
    setActiveId(batch.id);
    setCertificate({
      date: batch.certificate?.date ?? today(),
      invoice: batch.certificate?.invoice ?? "",
      dealer: batch.certificate?.dealer ?? "",
      address1: batch.certificate?.address1 ?? "",
      address2: batch.certificate?.address2 ?? "",
    });
    document.getElementById("certificate-workflow")?.scrollIntoView({ behavior: "smooth" });
  }

  function completeCertificate(event: React.FormEvent) {
    event.preventDefault();
    if (!active?.vins) return;
    updateBatch(active.id, {
      certificate: { ...certificate, completedAt: new Date().toISOString() },
    }, `Certificate packet completed for ${active.vins.length} trailers`);
    announce("Certificate packet completed. It is ready to print or save as PDF.");
  }

  function printPacket(batch: Batch, mode: "certificate" | "tags" = "certificate") {
    setActiveId(batch.id);
    setPrintMode(mode);
    window.setTimeout(() => window.print(), 100);
  }

  const displayBatch = useMemo(() => active && batches.find((b) => b.id === active.id), [active, batches]);

  return (
    <main className="app-shell" id="top">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Speedwagon VIN Generator home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <span className="brand-logo"><img src="/certificate-assets/speedwagon-logo.png" alt="" /></span>
          <span className="brand-copy"><strong>VIN Generator</strong><small>Speedwagon Industries</small></span>
        </a>
        <div className="top-actions">
          <span className="demo-badge">Workflow demo</span>
          <div className="role-menu">
            <button
              className="user-menu-button"
              type="button"
              aria-haspopup="menu"
              aria-expanded={roleMenuOpen}
              onClick={() => setRoleMenuOpen(!roleMenuOpen)}
            >
              <span className="user-avatar">DU</span>
              <span className="user-menu-copy"><strong>Demo User</strong><small>{role[0].toUpperCase() + role.slice(1)}</small></span>
              <span className="menu-chevron" aria-hidden="true">⌄</span>
            </button>
            {roleMenuOpen && (
              <div className="role-menu-popover" role="menu" aria-label="Switch demo role">
                <span>Switch role</span>
                {(["employee", "manager", "administrator"] as Role[]).map((item) => (
                  <button
                    key={item}
                    type="button"
                    role="menuitem"
                    className={role === item ? "active" : ""}
                    onClick={() => { setRole(item); setRoleMenuOpen(false); }}
                  >
                    <span>{item[0].toUpperCase() + item.slice(1)}</span>
                    {role === item && <span aria-hidden="true">✓</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>

      {notice && <div className="notice" role="status">{notice}</div>}

      <div className="workspace">
        {(role === "employee" || role === "administrator") && (
          <section className="panel form-panel">
            <div className="panel-heading"><div><p className="step-label">VIN request</p><h2>Create trailer batch</h2></div><span className="required-note">VINs generate after approval</span></div>
            <form onSubmit={submitBatch}>
              <div className="form-grid">
                <label>Trailer model<select value={form.model} onChange={e => setForm({ ...form, model: e.target.value })}>{Object.keys(modelDescriptors).map(x => <option key={x}>{x}</option>)}</select></label>
                <label>Model year<select value={form.year} onChange={e => setForm({ ...form, year: e.target.value })}>{Object.keys(yearCodes).map(x => <option key={x}>{x}</option>)}</select></label>
                <label>Plant<select value={form.plant} onChange={e => setForm({ ...form, plant: e.target.value })}>{Object.keys(plants).map(x => <option key={x}>{x}</option>)}</select></label>
                <label>Quantity<input type="number" min="1" max="25" required value={form.quantity} onChange={e => setForm({ ...form, quantity: e.target.value })} /></label>
                <label>Trailer type<input required value={form.trailerType} onChange={e => setForm({ ...form, trailerType: e.target.value })} /></label>
                <label>Shipping weight (lb)<input required value={form.shippingWeight} onChange={e => setForm({ ...form, shippingWeight: e.target.value })} /></label>
                <label>G.V.W.R. (lb)<input required value={form.gvwr} onChange={e => setForm({ ...form, gvwr: e.target.value })} /></label>
                <label className="wide">Production notes <span className="optional">(optional)</span><textarea value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} /></label>
              </div>
              <button className="primary-button" type="submit">Submit batch for approval</button>
            </form>
          </section>
        )}

        {(role === "manager" || role === "administrator") && (
          <section className="panel queue-panel">
            <div className="panel-heading"><div><p className="step-label">Shared queue</p><h2>Manager review</h2></div><span className="count-badge">{pending.length} pending</span></div>
            {pending.length === 0 ? <div className="empty-state">No batches are waiting for review.</div> : pending.map(batch => (
              <article className="review-card" key={batch.id}>
                <div className="review-top"><div><strong>{batch.quantity} × Model {batch.model}</strong><span>{batch.year} · {batch.plant} · submitted by {batch.submittedBy}</span></div><span className="status pending">Pending</span></div>
                <dl className="detail-grid"><div><dt>Type</dt><dd>{batch.trailerType}</dd></div><div><dt>Shipping weight</dt><dd>{batch.shippingWeight} lb</dd></div><div><dt>GVWR</dt><dd>{batch.gvwr} lb</dd></div></dl>
                <label>Manager comment <span className="optional">(required to return)</span><textarea value={activeId === batch.id ? managerComment : ""} onFocus={() => setActiveId(batch.id)} onChange={e => { setActiveId(batch.id); setManagerComment(e.target.value); }} /></label>
                <div className="button-row"><button className="primary-button compact" onClick={() => approve(batch)}>Approve batch</button><button className="secondary-button" onClick={() => returnBatch(batch)}>Return</button><button className="danger-button" onClick={() => updateBatch(batch.id, { status: "rejected", managerComment }, "Rejected and archived")}>Reject & archive</button></div>
              </article>
            ))}
          </section>
        )}

        <section className="panel records-panel">
          <div className="panel-heading"><div><p className="step-label">Records</p><h2>Trailer batches</h2></div><span className="count-badge">{batches.length} total</span></div>
          {batches.length === 0 ? <div className="empty-state">Your submitted batches will appear here.</div> : (
            <div className="record-list">{batches.map(batch => (
              <article className="record-row" key={batch.id}>
                <button className="record-main" onClick={() => setActiveId(batch.id)}>
                  <span><strong>Model {batch.model}</strong><small>{batch.quantity} trailers · {niceDate(batch.submittedAt)}</small></span>
                  <span className={`status ${batch.status}`}>{batch.status}</span>
                </button>
                {batch.managerComment && <p className="manager-note"><strong>Manager:</strong> {batch.managerComment}</p>}
                {batch.vins && <div className="vin-list">{batch.vins.map(vin => <code key={vin}>{vin}</code>)}</div>}
                <div className="button-row">
                  {batch.status === "returned" && role !== "manager" && <button className="secondary-button" onClick={() => resubmit(batch)}>Resubmit batch</button>}
                  {batch.status === "approved" && <button className="secondary-button" onClick={() => openCertificate(batch)}>{batch.certificate ? "View certificate packet" : "Complete certificate task"}</button>}
                  {batch.status === "approved" && <button className="secondary-button" onClick={() => printPacket(batch, "tags")}>Print VIN tags</button>}
                </div>
              </article>
            ))}</div>
          )}
        </section>
      </div>

      {displayBatch?.status === "approved" && displayBatch.vins && (
        <section className="certificate-section" id="certificate-workflow">
          <div className="panel certificate-form">
            <div className="panel-heading"><div><p className="step-label">Certificate workflow</p><h2>{displayBatch.certificate ? "Certificate packet ready" : `Complete all ${displayBatch.quantity} certificates`}</h2></div><span className="count-badge">No second approval</span></div>
            <form onSubmit={completeCertificate}>
              <div className="form-grid">
                <label>Certificate date<input type="date" required value={certificate.date} onChange={e => setCertificate({ ...certificate, date: e.target.value })} /></label>
                <label>Invoice number <span className="optional">(optional for demo)</span><input value={certificate.invoice} onChange={e => setCertificate({ ...certificate, invoice: e.target.value })} /></label>
                <label className="wide">Dealer / customer name<input required value={certificate.dealer} onChange={e => setCertificate({ ...certificate, dealer: e.target.value })} /></label>
                <label>Address line 1<input required value={certificate.address1} onChange={e => setCertificate({ ...certificate, address1: e.target.value })} /></label>
                <label>Address line 2 <span className="optional">(optional)</span><input value={certificate.address2} onChange={e => setCertificate({ ...certificate, address2: e.target.value })} /></label>
              </div>
              <div className="button-row"><button className="primary-button" type="submit">{displayBatch.certificate ? "Save certificate changes" : "Complete batch certificate"}</button>{displayBatch.certificate && <button type="button" className="secondary-button" onClick={() => printPacket(displayBatch, "certificate")}>Print / Save {displayBatch.quantity * 2}-page PDF</button>}</div>
              <p className="print-help">Print on letter paper at actual size, two-sided, flip on long edge. Each certificate front is followed by its backside.</p>
            </form>
          </div>
        </section>
      )}

      <footer><strong>Speedwagon Industries</strong><span>Prototype workflow · Google Workspace sign-in and email notifications come with the production backend.</span></footer>

      {printMode === "certificate" && displayBatch?.status === "approved" && displayBatch.vins && (
        <div className="print-packet" aria-hidden="true">
          {displayBatch.vins.map(vin => (
            <div className="certificate-pair" key={vin}>
              <section className="certificate-page certificate-front">
                <div className="certificate-content">
                  <header className="certificate-header">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/certificate-assets/speedwagon-logo.png" alt="Speedwagon Industries" />
                    <div>
                      <p>Manufacturer&apos;s</p>
                      <h1>Certificate of Origin</h1>
                      <span>For a trailer</span>
                    </div>
                  </header>

                  <div className="certificate-rule" />

                  <section className="cert-meta">
                    <div><b>Date</b><span>{niceDate(displayBatch.certificate?.date ?? certificate.date)}</span></div>
                    <div><b>Invoice number</b><span>{(displayBatch.certificate?.invoice ?? certificate.invoice) || "-"}</span></div>
                  </section>

                  <section className="cert-vin">
                    <b>Trailer identification number</b>
                    <strong>{vin}</strong>
                  </section>

                  <section className="cert-vehicle-grid">
                    <div><b>Year</b><span>{displayBatch.year}</span></div>
                    <div><b>Make</b><span>Speedwagon</span></div>
                    <div><b>Model</b><span>{displayBatch.model}</span></div>
                    <div><b>Type</b><span>{displayBatch.trailerType}</span></div>
                    <div><b>Shipping weight</b><span>{displayBatch.shippingWeight} lb</span></div>
                    <div><b>G.V.W.R.</b><span>{displayBatch.gvwr} lb</span></div>
                  </section>

                  <p className="cert-legal">
                    I, the undersigned authorized representative of the company, firm or corporation
                    named below, hereby certify that the new trailer described above is the property
                    of the said company, firm or corporation and is transferred on the above date and
                    under the invoice number indicated to the following distributor or dealer.
                  </p>

                  <section className="cert-dealer">
                    <b>Name of distributor, dealer, etc.</b>
                    <strong>{displayBatch.certificate?.dealer ?? certificate.dealer}</strong>
                    <span>{displayBatch.certificate?.address1 ?? certificate.address1}</span>
                    {(displayBatch.certificate?.address2 ?? certificate.address2) && (
                      <span>{displayBatch.certificate?.address2 ?? certificate.address2}</span>
                    )}
                  </section>

                  <p className="cert-legal cert-transfer">
                    It is further certified that this was the first transfer of such a new trailer
                    in ordinary trade and commerce.
                  </p>

                  <section className="cert-signature">
                    <div className="cert-company">
                      <strong>Speedwagon Industries</strong>
                      <span>15720 Lincoln St NE</span>
                      <span>Andover, MN 55304</span>
                    </div>
                    <div className="signature-block">
                      <span className="signature-line" />
                      <small>Signature of authorized representative - sign in ink</small>
                    </div>
                  </section>

                  <footer className="certificate-footer">
                    <span>Manufacturer&apos;s Certificate of Origin</span>
                    <span>{vin}</span>
                  </footer>
                </div>
              </section>
              <section className="certificate-page certificate-back">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/certificate-assets/certificate-back.png" alt="" />
              </section>
            </div>
          ))}
        </div>
      )}
      {printMode === "tags" && displayBatch?.status === "approved" && displayBatch.vins && (
        <div className="print-packet print-tags" aria-hidden="true">
          <section className="tag-sheet">
            {displayBatch.vins.map(vin => (
              <div className="vin-tag" key={vin}>
                <strong>SPEEDWAGON INDUSTRIES</strong>
                <span>TRAILER IDENTIFICATION</span>
                <code>{vin}</code>
                <div><span>MODEL {displayBatch.model}</span><span>YEAR {displayBatch.year}</span><span>GVWR {displayBatch.gvwr} LB</span></div>
              </div>
            ))}
          </section>
        </div>
      )}
    </main>
  );
}
