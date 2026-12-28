"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { useWorkspace } from "./workspace";
export default function Welcome() {
  const [ordered, setOrdered] = useState(false);
  const { dataset, ready } = useWorkspace();
  return (
    <main id="main" className="welcome-main">
      <div className="welcome-layout">
        <div className="welcome-copy">
          <p className="intro-line">A better reading of your data.</p>
          <h1>
            <Link href="/source">
              <span>From messy records</span>
              <span>to meaningful stories.</span>
            </Link>
          </h1>
          <p className="welcome-description">
            Bring the records you have.
            <br />
            See the patterns, the exceptions, and the evidence behind them.
          </p>
          <Link className="primary-button start-button" href="/source">
            Start with your data
            <ArrowRight size={20} />
          </Link>
          <p className="welcome-footnote">
            JSON in. Context out. Your original data stays intact.
          </p>
          {ready && dataset && (
            <Link className="resume-link" href="/dashboard">
              Continue your analysis of {dataset.filename}
            </Link>
          )}
        </div>
        <div className="welcome-proof">
          <div
            className={`record-proof ${ordered ? "is-ordered" : ""}`}
            aria-label="Interactive example of records becoming an ordered timeline"
          >
            <div className="proof-title">
              <span>Same source. A clearer reading.</span>
              <span className="proof-corner">FICTIONAL EXAMPLE</span>
            </div>
            <div className="proof-paper paper-one">
              <span className="record-ref">SOURCE 07</span>
              <code>
                &quot;filed&quot;: <mark>&quot;29/10/2019&quot;</mark>
                <br />
                &quot;revenue&quot;: 214.7
                <br />
                &quot;unit&quot;: &quot;lakhs&quot;
              </code>
            </div>
            <div className="proof-paper paper-two">
              <span className="record-ref">SOURCE 08</span>
              <code>
                &quot;filed&quot;: &quot;2019-10-29&quot;
                <br />
                &quot;revenue&quot;: 214.7
                <br />
                &quot;unit&quot;: &quot;lakhs&quot;
              </code>
            </div>
            <div className="proof-paper paper-three">
              <span className="record-ref">SOURCE 16</span>
              <code>
                &quot;year&quot;: &quot;2022-23&quot;
                <br />
                &quot;revenue&quot;: <mark>6.38</mark>
                <br />
                &quot;unit&quot;: &quot;crores&quot;
              </code>
            </div>
            <div className="proof-result" aria-hidden={!ordered}>
              <span>CHRONOLOGICAL / INR</span>
              <div>
                <b>2018–19</b>
                <strong>₹21,470,000</strong>
              </div>
              <div>
                <b>2022–23</b>
                <strong>₹63,800,000</strong>
              </div>
              <p>Duplicate counted once. Source kept intact.</p>
            </div>
            <div className="proof-baseline" role="status">
              {ordered
                ? "One timeline. One unit. Every source retained."
                : "Mixed dates. Repeated records. Different scales."}
            </div>
          </div>
          <button
            className="proof-toggle"
            aria-pressed={ordered}
            onClick={() => setOrdered((v) => !v)}
          >
            {ordered ? "Replay the transformation" : "See the records line up"}
          </button>
        </div>
      </div>
      <div className="welcome-bottom">
        {[
          {
            title: "Choose your source.",
            detail: "Your JSON or a ready-made example.",
          },
          {
            title: "Compare two views.",
            detail: "Raw records and treated data.",
          },
          {
            title: "Follow the evidence.",
            detail: "Every anomaly has a handling trail.",
          },
        ].map((s, i) => (
          <div key={s.title}>
            <span className="bottom-number">0{i + 1}</span>
            <p>
              {s.title}
              <br />
              <strong>{s.detail}</strong>
            </p>
          </div>
        ))}
      </div>
    </main>
  );
}
