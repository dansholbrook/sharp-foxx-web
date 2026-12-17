// ============================================================================
// /terms -- PLACEHOLDER. The terms of service and privacy notice are counsel's
// text, and counsel has not supplied them. The version a fan accepts is
// 'terms-draft-v0' (sharp-foxx-api src/common/terms.ts), and the API refuses to
// start on a server while that version is a draft. Replace this page and bump
// the version together.
// ============================================================================
import { BackLink } from '../back-link';

export default function TermsPage() {
  return (
    <main className="jl-page">
      <BackLink fallbackHref="/" fallbackLabel="home" />
      <h1 className="jl-title">Terms of service and privacy notice</h1>
      <p className="jl-note">Draft. The final text is being prepared and will replace this page before launch.</p>
    </main>
  );
}
