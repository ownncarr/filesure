"use client";
export type UploadStage = "idle" | "reading" | "validating" | "ready" | "error";
export default function UploadGlyph({
  stage,
  drag,
}: {
  stage: UploadStage;
  drag: boolean;
}) {
  return (
    <div
      className={`upload-glyph glyph-${stage} ${drag ? "glyph-dragging" : ""}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 100 100">
        <g className="upload-sheet sheet-back">
          <path d="M27 14h37l17 17v56H27z" />
        </g>
        <g className="upload-sheet sheet-front">
          <path d="M20 10h38l20 20v57H20z" />
          <path d="M58 10v21h20" />
          <path className="document-line" d="M32 48h33M32 59h25M32 70h30" />
        </g>
        <path className="upload-arrow" d="M49 69V36m-12 12 12-12 12 12" />
        <path className="upload-scan" d="M24 42h50" />
        <g className="upload-success">
          <circle cx="76" cy="76" r="18" />
          <path d="m67 76 6 6 12-13" />
        </g>
        <g className="upload-failure">
          <circle cx="76" cy="76" r="18" />
          <path d="m70 70 12 12m0-12-12 12" />
        </g>
      </svg>
    </div>
  );
}
