'use client';

// ============================================================================
// THE AGE-GATE INPUT -- one component, one contract.
//
// It renders the SERVER'S wording (terms.text, never a literal) and reports an
// AgeGateAnswer, or null while there is no valid answer. That is the whole
// contract. Every door that asks the question uses this component and nothing
// else: the QR join form (/g/[code]), the /join signup page, and the gate prompt
// (age-gate.tsx). The API side is evaluateAgeGate in
// sharp-foxx-api/src/common/age-gate.ts, which returns a record or refuses.
//
// COUNSEL HAS NOT ANSWERED checkbox versus date of birth
// (sharp-foxx-api/docs/join/AGE_GATE_FOR_COUNSEL.md). Their answer touches THIS
// FILE and the API contract, and no caller. A date-of-birth version would render
// a date input here and report { kind: 'dob', ... } -- after counsel has weighed
// what a refusal on a stated age means (actual knowledge; see age-gate.tsx).
// Checkbox today.
// ============================================================================

import type { AgeAttestationTerms, AgeGateAnswer } from './api';

export function AgeGateField({
  terms, value, onChange, disabled, className,
}: {
  terms: AgeAttestationTerms;
  value: AgeGateAnswer | null;
  onChange: (answer: AgeGateAnswer | null) => void;
  disabled?: boolean;
  className?: string;   // each caller keeps its own layout class
}) {
  return (
    <label className={className ?? 'checkbox-label'}>
      <input
        type="checkbox"
        checked={value !== null}
        disabled={disabled}
        // The answer carries the VERSION of the words just rendered, so the
        // version stored against the fan is the one they were actually shown.
        onChange={(e) => onChange(e.target.checked ? { kind: 'checkbox', checked: true, version: terms.version } : null)}
      />
      {terms.text}
    </label>
  );
}
