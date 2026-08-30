import { memo } from "react";

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

function DigitRoller({ digit, spinKey }: { digit: number; spinKey: number }) {
  return (
    <span className="digit-window" style={{ width: "1ch" }} aria-hidden="true">
      <span
        className="digit-strip"
        style={{ transform: `translateY(-${digit}em)` }}
        data-spin={spinKey}
      >
        {DIGITS.map((d) => (
          <span key={d} className="digit-cell">
            {d}
          </span>
        ))}
      </span>
    </span>
  );
}

interface OdometerProps {
  value: number | null;
  /** bump this on every change to re-trigger spin settling */
  spinKey: number;
}

/**
 * Mechanical rolling-digit counter. Each decimal position is a vertical strip
 * of 0–9 that translates to the active digit, so increases roll upward and
 * decreases roll downward — the direction of motion encodes the direction of
 * the audience change. Positions are keyed from the right so the ones column
 * keeps its identity when the number gains a digit.
 */
function OdometerInner({ value, spinKey }: OdometerProps) {
  if (value === null) {
    return (
      <span className="inline-flex items-baseline gap-[0.12em] text-fog-500">
        {[0, 1, 2].map((i) => (
          <span key={i} className="digit-window" style={{ width: "1ch" }}>
            <span className="digit-cell">–</span>
          </span>
        ))}
      </span>
    );
  }

  const text = value.toLocaleString("en-US");
  // Key tokens by distance from the right so digit columns keep identity.
  const reversed = text.split("").reverse();
  const tokens = reversed
    .map((ch, i) => ({
      ch,
      key: /\d/.test(ch) ? `pos-${i}` : `sep-${i}`,
      isDigit: /\d/.test(ch),
    }))
    .reverse();

  return (
    <span className="inline-flex items-baseline">
      {tokens.map((t) =>
        t.isDigit ? (
          <span key={t.key} className="rise-in inline-block">
            <DigitRoller digit={Number(t.ch)} spinKey={spinKey} />
          </span>
        ) : (
          <span
            key={t.key}
            className="rise-in inline-block text-[0.55em] font-medium text-fog-500"
            style={{ transform: "translateY(-0.08em)" }}
            aria-hidden="true"
          >
            {t.ch}
          </span>
        )
      )}
      <span className="sr-only">{text}</span>
    </span>
  );
}

const Odometer = memo(OdometerInner);
export default Odometer;
