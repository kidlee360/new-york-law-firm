"use client";

/** Last resort, shown only if the page frame itself fails. It can't rely on the app's styles. */
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", textAlign: "center", padding: "20vh 2rem" }}>
        <title>Something went wrong | LegalCase NY</title>
        <h1>Something went wrong</h1>
        <p>LegalCase NY couldn&apos;t load. Anything you had already saved is safe.</p>
        <button onClick={() => retry()} style={{ padding: "0.6rem 1.2rem", cursor: "pointer" }}>Try again</button>
      </body>
    </html>
  );
}
