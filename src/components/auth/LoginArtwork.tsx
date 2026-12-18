export function MobilePharmacySvg() {
  return (
    <svg
      viewBox="0 0 120 76"
      className="h-16 w-24 shrink-0"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Soft backdrop */}
      <ellipse cx="60" cy="64" rx="46" ry="7" fill="#F1F5F9" />

      {/* Blister pack (back-right) */}
      <g transform="rotate(9 78 36)">
        <rect
          x="60"
          y="14"
          width="34"
          height="44"
          rx="6"
          fill="#F8FAFC"
          stroke="#CBD5E1"
          strokeWidth="1.5"
        />
        <circle cx="71" cy="26" r="4" fill="#CCFBF1" stroke="#0F766E" strokeWidth="1.25" />
        <circle cx="83" cy="26" r="4" fill="#CCFBF1" stroke="#0F766E" strokeWidth="1.25" />
        <circle cx="71" cy="38" r="4" fill="#CCFBF1" stroke="#0F766E" strokeWidth="1.25" />
        <circle cx="83" cy="38" r="4" fill="#CCFBF1" stroke="#0F766E" strokeWidth="1.25" />
        <circle cx="71" cy="50" r="4" fill="#E2E8F0" />
        <circle cx="83" cy="50" r="4" fill="#CCFBF1" stroke="#0F766E" strokeWidth="1.25" />
      </g>

      {/* Medicine bottle (center-left) */}
      <rect x="33" y="10" width="22" height="8" rx="2.5" fill="#0F766E" />
      <rect x="36" y="18" width="16" height="4" fill="#14B8A6" />
      <rect
        x="27"
        y="22"
        width="34"
        height="40"
        rx="6"
        fill="#FFFFFF"
        stroke="#0F766E"
        strokeWidth="1.75"
      />
      <rect x="31" y="30" width="26" height="20" rx="3" fill="#F0FDFA" />
      {/* Pharmacy cross on label */}
      <rect x="42.2" y="34" width="3.6" height="12" rx="1" fill="#0F766E" />
      <rect x="38" y="38.2" width="12" height="3.6" rx="1" fill="#0F766E" />

      {/* Capsule accent */}
      <g transform="rotate(-24 20 52)">
        <rect x="11" y="48" width="18" height="8" rx="4" fill="#FFFFFF" stroke="#0F766E" strokeWidth="1.4" />
        <path d="M11 52C11 49.7909 12.7909 48 15 48H20V56H15C12.7909 56 11 54.2091 11 52Z" fill="#14B8A6" />
      </g>
    </svg>
  );
}

export function DesktopPharmacyIllustration() {
  return (
    <svg
      viewBox="0 0 460 360"
      className="w-full max-w-[430px]"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="meddesk-card-grad" x1="60" y1="40" x2="390" y2="300" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F0FDFA" />
          <stop offset="100%" stopColor="#F8FAFC" />
        </linearGradient>
        <linearGradient id="meddesk-teal-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0F766E" />
          <stop offset="100%" stopColor="#0D9488" />
        </linearGradient>
      </defs>

      {/* Clean light geometric backdrop on white canvas */}
      <circle cx="235" cy="182" r="142" fill="#F8FAFC" />
      <circle cx="235" cy="182" r="110" fill="#F0FDFA" />
      <ellipse cx="230" cy="316" rx="164" ry="14" fill="#F1F5F9" />

      {/* Subtle decorative dots */}
      <circle cx="88" cy="96" r="4" fill="#99F6E4" />
      <circle cx="104" cy="82" r="2.5" fill="#CBD5E1" />
      <circle cx="386" cy="116" r="4" fill="#99F6E4" />
      <circle cx="372" cy="98" r="2.5" fill="#CBD5E1" />

      {/* POS / Pharmacy Dashboard Window */}
      <rect
        x="78"
        y="64"
        width="268"
        height="198"
        rx="16"
        fill="#FFFFFF"
        stroke="#E2E8F0"
        strokeWidth="1.75"
      />
      {/* Top bar */}
      <path
        d="M78 80C78 71.1634 85.1634 64 94 64H330C338.837 64 346 71.1634 346 80V94H78V80Z"
        fill="url(#meddesk-card-grad)"
      />
      <line x1="78" y1="94" x2="346" y2="94" stroke="#E2E8F0" strokeWidth="1.25" />
      <circle cx="96" cy="79" r="3.5" fill="#CBD5E1" />
      <circle cx="108" cy="79" r="3.5" fill="#CBD5E1" />
      <circle cx="120" cy="79" r="3.5" fill="#CBD5E1" />
      <rect x="252" y="73" width="76" height="12" rx="6" fill="#CCFBF1" />
      <rect x="262" y="77.5" width="56" height="3" rx="1.5" fill="#0F766E" />

      {/* Left sidebar strip inside illustration */}
      <rect x="92" y="108" width="52" height="138" rx="8" fill="#F8FAFC" />
      <rect x="100" y="118" width="36" height="10" rx="4" fill="#0F766E" />
      <rect x="100" y="136" width="30" height="6" rx="3" fill="#CBD5E1" />
      <rect x="100" y="150" width="34" height="6" rx="3" fill="#E2E8F0" />
      <rect x="100" y="164" width="26" height="6" rx="3" fill="#E2E8F0" />
      <rect x="100" y="178" width="32" height="6" rx="3" fill="#E2E8F0" />

      {/* Main area rows: Medicine batch & FEFO lines */}
      <rect x="156" y="108" width="174" height="38" rx="8" fill="#F0FDFA" stroke="#99F6E4" strokeWidth="1.25" />
      <rect x="166" y="117" width="68" height="6" rx="3" fill="#0F766E" />
      <rect x="166" y="129" width="44" height="5" rx="2.5" fill="#5EEAD4" />
      <rect x="278" y="118" width="42" height="18" rx="5" fill="#0F766E" />
      <rect x="287" y="125.5" width="24" height="3" rx="1.5" fill="#FFFFFF" />

      <rect x="156" y="154" width="174" height="36" rx="8" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.25" />
      <rect x="166" y="163" width="80" height="5.5" rx="2.75" fill="#334155" />
      <rect x="166" y="174" width="54" height="4.5" rx="2.25" fill="#CBD5E1" />
      <rect x="284" y="165" width="36" height="14" rx="4" fill="#F1F5F9" />

      <rect x="156" y="198" width="174" height="48" rx="8" fill="#F8FAFC" stroke="#E2E8F0" strokeWidth="1.25" />
      {/* Mini bar / stock indicator inside card */}
      <rect x="168" y="226" width="12" height="12" rx="3" fill="#CCFBF1" />
      <rect x="186" y="218" width="12" height="20" rx="3" fill="#5EEAD4" />
      <rect x="204" y="212" width="12" height="26" rx="3" fill="#14B8A6" />
      <rect x="222" y="206" width="12" height="32" rx="3" fill="#0F766E" />
      <rect x="252" y="210" width="66" height="6" rx="3" fill="#0F766E" />
      <rect x="266" y="222" width="52" height="5" rx="2.5" fill="#94A3B8" />
      <rect x="276" y="232" width="42" height="4" rx="2" fill="#CBD5E1" />

      {/* Rx / Medicine Bottle (Foreground right) */}
      <g>
        <rect x="318" y="178" width="52" height="15" rx="5" fill="#0F766E" />
        <rect x="325" y="193" width="38" height="7" fill="#14B8A6" />
        <rect
          x="306"
          y="200"
          width="76"
          height="98"
          rx="12"
          fill="#FFFFFF"
          stroke="#0F766E"
          strokeWidth="2.25"
        />
        <rect x="316" y="218" width="56" height="50" rx="6" fill="#F0FDFA" />
        {/* Medical cross on bottle */}
        <rect x="340" y="228" width="8" height="26" rx="2" fill="url(#meddesk-teal-grad)" />
        <rect x="331" y="237" width="26" height="8" rx="2" fill="url(#meddesk-teal-grad)" />
        <rect x="324" y="278" width="40" height="5" rx="2.5" fill="#CBD5E1" />
      </g>

      {/* Blister strip (Foreground bottom-left) */}
      <g transform="rotate(-11 92 260)">
        <rect
          x="60"
          y="214"
          width="72"
          height="88"
          rx="11"
          fill="#FFFFFF"
          stroke="#CBD5E1"
          strokeWidth="2"
        />
        <circle cx="82" cy="238" r="8" fill="#CCFBF1" stroke="#0F766E" strokeWidth="1.5" />
        <circle cx="110" cy="238" r="8" fill="#CCFBF1" stroke="#0F766E" strokeWidth="1.5" />
        <circle cx="82" cy="260" r="8" fill="#CCFBF1" stroke="#0F766E" strokeWidth="1.5" />
        <circle cx="110" cy="260" r="8" fill="#E2E8F0" />
        <circle cx="82" cy="282" r="8" fill="#CCFBF1" stroke="#0F766E" strokeWidth="1.5" />
        <circle cx="110" cy="282" r="8" fill="#CCFBF1" stroke="#0F766E" strokeWidth="1.5" />
      </g>

      {/* Floating Capsule (bottom center) */}
      <g transform="rotate(-18 225 292)">
        <rect
          x="196"
          y="278"
          width="46"
          height="20"
          rx="10"
          fill="#FFFFFF"
          stroke="#0F766E"
          strokeWidth="2"
        />
        <path
          d="M196 288C196 282.477 200.477 278 206 278H219V298H206C200.477 298 196 293.523 196 288Z"
          fill="#14B8A6"
        />
      </g>

      {/* Floating FEFO Verified Badge (top-right) */}
      <g>
        <rect
          x="294"
          y="42"
          width="112"
          height="42"
          rx="12"
          fill="#FFFFFF"
          stroke="#E2E8F0"
          strokeWidth="1.5"
        />
        <circle cx="315" cy="63" r="10" fill="#CCFBF1" />
        <path
          d="M310.5 63.5L313.5 66.5L319.5 60"
          stroke="#0F766E"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="332" y="55" width="58" height="5" rx="2.5" fill="#0F172A" />
        <rect x="332" y="65" width="42" height="4.5" rx="2.25" fill="#64748B" />
      </g>
    </svg>
  );
}
