export function MailNeighborhood() {
  return (
    <svg
      className="mail-neighborhood"
      viewBox="0 0 1000 560"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      data-mail-neighborhood="true"
    >
      <defs>
        <linearGradient id="mail-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f7f1e6" />
          <stop offset="0.55" stopColor="#eef6f2" />
          <stop offset="1" stopColor="#e7efe4" />
        </linearGradient>
        <linearGradient id="mail-hill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d5e4d4" />
          <stop offset="1" stopColor="#c5d7c4" />
        </linearGradient>
        <linearGradient id="mail-road" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#e8d3b4" />
          <stop offset="1" stopColor="#dfc6a4" />
        </linearGradient>
      </defs>

      <rect width="1000" height="560" fill="url(#mail-sky)" />
      <circle cx="860" cy="72" r="32" fill="#f6e7d4" opacity="0.7" />
      <ellipse cx="180" cy="150" rx="220" ry="50" fill="url(#mail-hill)" opacity="0.7" />
      <ellipse cx="620" cy="138" rx="280" ry="56" fill="#d7efe9" opacity="0.45" />
      <path d="M0 230c140-30 250-14 390 8 150 24 280-8 610-20v330H0z" fill="#dce8d4" />
      <path d="M0 300c180-16 320 14 500 8 190-8 310-24 500-8v260H0z" fill="#d3e0cc" />

      <g data-mail-house="everyday" opacity="0.92">
        <rect x="78" y="148" width="118" height="74" rx="6" fill="#f6efe3" stroke="#d7c4a8" />
        <path d="M68 156l69-44 69 44z" fill="#c98962" />
        <rect x="124" y="176" width="26" height="46" rx="3" fill="#0e7c72" opacity="0.75" />
        <rect x="92" y="168" width="22" height="18" rx="2" fill="#d7efe9" stroke="#b7cfc8" />
        <rect x="160" y="168" width="22" height="18" rx="2" fill="#d7efe9" stroke="#b7cfc8" />
        <rect x="196" y="190" width="8" height="22" rx="1" fill="#8a6232" />
        <rect x="190" y="182" width="20" height="12" rx="2" fill="#c56a3a" />
      </g>

      <g data-mail-house="scholar" opacity="0.9">
        <rect x="438" y="128" width="132" height="82" rx="6" fill="#f4f7f4" stroke="#c9d5cc" />
        <path d="M426 136l78-48 78 48z" fill="#6f8f86" />
        <rect x="490" y="162" width="28" height="48" rx="3" fill="#3d6d7a" opacity="0.8" />
        <rect x="454" y="154" width="24" height="20" rx="2" fill="#c5e4ea" stroke="#b7cfc8" />
        <rect x="530" y="154" width="24" height="20" rx="2" fill="#c5e4ea" stroke="#b7cfc8" />
        <rect x="548" y="108" width="12" height="28" fill="#8d6a4a" />
        <rect x="572" y="182" width="8" height="22" rx="1" fill="#8a6232" />
        <rect x="566" y="174" width="20" height="12" rx="2" fill="#c56a3a" />
      </g>

      <g data-mail-house="studio" opacity="0.92">
        <rect x="792" y="150" width="124" height="72" rx="6" fill="#fff6ee" stroke="#e0cbb3" />
        <path d="M782 158l72-42 72 42z" fill="#c56a3a" opacity="0.85" />
        <rect x="838" y="176" width="26" height="46" rx="3" fill="#8d4320" opacity="0.78" />
        <rect x="808" y="168" width="22" height="18" rx="2" fill="#f6e7d4" stroke="#e0cbb3" />
        <rect x="876" y="168" width="22" height="18" rx="2" fill="#f6e7d4" stroke="#e0cbb3" />
        <rect x="916" y="190" width="8" height="22" rx="1" fill="#8a6232" />
        <rect x="910" y="182" width="20" height="12" rx="2" fill="#0e7c72" />
      </g>

      <g fill="#8eaa86" opacity="0.7">
        <ellipse cx="250" cy="198" rx="18" ry="26" />
        <rect x="246" y="214" width="8" height="20" fill="#8a6232" />
        <ellipse cx="360" cy="190" rx="16" ry="22" />
        <rect x="356" y="204" width="7" height="18" fill="#8a6232" />
        <ellipse cx="700" cy="194" rx="20" ry="28" />
        <rect x="696" y="212" width="8" height="22" fill="#8a6232" />
        <ellipse cx="960" cy="204" rx="14" ry="20" />
        <rect x="956" y="216" width="7" height="16" fill="#8a6232" />
      </g>

      <path
        data-mail-road="upper"
        d="M50 292c90-16 150 10 230 4 90-8 150-18 240-6 80 12 160 4 250-10 50-8 110-2 180 8"
        fill="none"
        stroke="#eadcc6"
        strokeWidth="18"
        strokeLinecap="round"
        opacity="0.95"
      />
      <path
        data-mail-road="main"
        d="M30 368c100-22 160-4 250 12 90 16 160-16 250-8 100 10 170 24 260 8 70-12 140-6 190 6"
        fill="none"
        stroke="url(#mail-road)"
        strokeWidth="30"
        strokeLinecap="round"
      />
      <path
        data-mail-road="lower"
        d="M40 468c110 16 190-8 280 4 100 14 180-16 280-6 90 10 180 20 300 2"
        fill="none"
        stroke="#e4d0b4"
        strokeWidth="20"
        strokeLinecap="round"
      />

      <g fill="#b7c9a8" opacity="0.75">
        <ellipse cx="150" cy="500" rx="40" ry="13" />
        <ellipse cx="500" cy="512" rx="52" ry="15" />
        <ellipse cx="830" cy="496" rx="42" ry="13" />
      </g>

      <g data-mail-rest="everyday">
        <ellipse cx="180" cy="498" rx="44" ry="14" fill="#cfe0c4" />
        <rect x="148" y="478" width="64" height="8" rx="3" fill="#c4a574" />
        <rect x="154" y="486" width="6" height="14" fill="#8a6232" />
        <rect x="200" y="486" width="6" height="14" fill="#8a6232" />
      </g>
      <g data-mail-rest="scholar">
        <ellipse cx="500" cy="512" rx="52" ry="16" fill="#cfe0c4" />
      </g>
      <g data-mail-rest="studio">
        <ellipse cx="820" cy="492" rx="46" ry="14" fill="#cfe0c4" />
        <rect x="792" y="472" width="58" height="8" rx="3" fill="#c4a574" />
        <rect x="798" y="480" width="6" height="14" fill="#8a6232" />
        <rect x="838" y="480" width="6" height="14" fill="#8a6232" />
      </g>
    </svg>
  );
}
