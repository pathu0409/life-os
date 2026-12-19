// Decorative left half of the sign-in card: a calendar sheet and a clock that
// stick out above the card, over the app name in large letters.
export function AuthArtwork() {
  const edge = '#232b45';

  return (
    <div aria-hidden="true" className="auth-art hidden md:flex relative flex-col justify-end p-10 rounded-l-2xl">
      <p className="text-8xl font-black tracking-tighter leading-none text-white">LIFE OS</p>
      <p className="text-lg font-semibold text-white mt-2">Lịch, bảng công và lớp học của bạn</p>

      <svg viewBox="0 0 360 300" className="absolute left-1/2 -translate-x-1/2 -top-14 w-[78%]">
        <g transform="rotate(-7 170 150)">
          <rect x="62" y="48" width="220" height="200" rx="18" fill={edge} opacity="0.18" transform="translate(8 12)" />
          <rect x="62" y="48" width="220" height="200" rx="18" fill="#fff" />
          <path d="M62 66a18 18 0 0 1 18-18h184a18 18 0 0 1 18 18v32H62z" fill="#6366f1" />
          {[108, 172, 236].map((x) => (
            <rect key={x} x={x - 6} y="32" width="12" height="34" rx="6" fill={edge} />
          ))}
          {[0, 1, 2].map((row) =>
            [0, 1, 2, 3].map((col) => (
              <rect key={`${row}-${col}`} x={80 + col * 48} y={116 + row * 40} width="38" height="28" rx="7" fill="#e2e8f0" />
            )),
          )}
          <rect x="128" y="116" width="38" height="68" rx="7" fill="#fbbf24" />
          <rect x="224" y="156" width="38" height="68" rx="7" fill="#f472b6" />
          <rect x="80" y="196" width="38" height="28" rx="7" fill="#34d399" />
        </g>

        <circle cx="286" cy="220" r="52" fill="#fff" stroke={edge} strokeWidth="9" />
        <path d="M286 188v34l22 14" fill="none" stroke={edge} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />

        <circle cx="62" cy="88" r="28" fill="#34d399" stroke="#fff" strokeWidth="6" />
        <path d="M50 88l9 9 16-18" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
