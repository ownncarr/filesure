import Link from "next/link";

export function SiteChrome({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="product-head">
        <Link className="wordmark" href="/" aria-label="Filesure welcome">
          <span>
            filesure<span className="logo-period">.</span>
          </span>
        </Link>
      </header>
      {children}
    </>
  );
}
