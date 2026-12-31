"use client";
import { useEffect, useRef } from "react";
import { Check, X } from "lucide-react";
import { ANALYSIS_STAGES } from "@/lib/analysis-stages";
export type BuildState = {
  step: number;
  complete: boolean;
  records?: number;
  measures?: number;
};
export default function BuildFeedback({
  open,
  state,
  onCancel,
}: {
  open: boolean;
  state: BuildState;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (open && !el?.open) el?.showModal();
    else if (!open && el?.open) el.close();
  }, [open]);
  const current =
    ANALYSIS_STAGES[Math.min(state.step, ANALYSIS_STAGES.length - 1)];
  return (
    <dialog
      ref={ref}
      className={`build-feedback ${state.complete ? "build-ready" : "build-running"}`}
      aria-labelledby="build-title"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
    >
      <div className="build-toolbar">
        <span>{state.complete ? "Analysis complete" : "Local analysis"}</span>
        <button aria-label="Cancel dashboard build" onClick={onCancel}>
          <X size={18} />
        </button>
      </div>
      <div className="build-illustration" aria-hidden="true">
        <svg viewBox="0 0 420 140">
          <path className="build-connector" d="M115 70h160" />
          <g className="build-document">
            <path d="M48 24h48l20 20v74H48z" />
            <path d="M96 24v21h20M63 61h36M63 75h25M63 89h31" />
          </g>
          <g className="build-packets">
            <rect x="143" y="63" width="12" height="12" />
            <rect x="184" y="63" width="12" height="12" />
            <rect x="225" y="63" width="12" height="12" />
          </g>
          <g className="build-chart">
            <path d="M285 24v93h92" />
            <rect
              className="build-bar bar-one"
              x="302"
              y="83"
              width="14"
              height="33"
            />
            <rect
              className="build-bar bar-two"
              x="327"
              y="55"
              width="14"
              height="61"
            />
            <rect
              className="build-bar bar-three"
              x="352"
              y="36"
              width="14"
              height="80"
            />
          </g>
          <g className="build-complete-check">
            <circle cx="210" cy="70" r="28" />
            <path d="m196 70 10 10 19-21" />
          </g>
        </svg>
      </div>
      <h2 id="build-title">
        {state.complete
          ? "Your dashboard is ready."
          : "Making sense of your records."}
      </h2>
      <p className="build-description" role="status" aria-live="polite">
        {state.complete
          ? `${state.records} source records · ${state.measures} numeric measures. Opening your dashboard…`
          : current.detail}
      </p>
      <div
        className="build-progress"
        role="progressbar"
        aria-label="Analysis stages completed"
        aria-valuemin={0}
        aria-valuemax={ANALYSIS_STAGES.length}
        aria-valuenow={state.complete ? ANALYSIS_STAGES.length : state.step}
        aria-valuetext={
          state.complete
            ? "Analysis complete"
            : `${state.step} stages finished; ${current.name} in progress`
        }
      >
        <span
          style={{
            width: `${(state.complete ? 1 : state.step / ANALYSIS_STAGES.length) * 100}%`,
          }}
        />
      </div>
      <ol className="build-stages">
        {ANALYSIS_STAGES.map((stage, index) => {
          const done = state.complete || index < state.step,
            active = !state.complete && index === state.step;
          return (
            <li
              key={stage.name}
              className={
                done ? "stage-done" : active ? "stage-active" : "stage-waiting"
              }
              aria-current={active ? "step" : undefined}
            >
              <span className="stage-marker">
                {done ? (
                  <Check size={12} />
                ) : (
                  String(index + 1).padStart(2, "0")
                )}
              </span>
              <span>{stage.name}</span>
              {active && <span className="stage-activity" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>
      <div className="build-footer">
        <span>Your source stays on this device.</span>
        <button className="text-button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </dialog>
  );
}
