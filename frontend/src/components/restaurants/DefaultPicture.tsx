import type { ReactNode } from 'react';

/**
 * Drawings shown while a restaurant has no photo. They are clearly drawings,
 * so nobody takes them for a picture of the place.
 */

type Kind =
  | 'pizza' | 'burger' | 'fish' | 'grill' | 'chicken' | 'kebab'
  | 'pasta' | 'asian' | 'sweets' | 'coffee' | 'fries' | 'couscous' | 'plate';

// The name says more than the category, so it is checked first. Specific before general.
const NAME_HINTS: [RegExp, Kind][] = [
  [/pizz|بيتزا/i, 'pizza'],
  [/burger|برغر|برجر/i, 'burger'],
  [/poisson|sardine|crevette|fruits? de mer|p[eê]cheu?r|سمك|أسماك|اسماك|حوت|بحر/i, 'fish'],
  [/kebab|kebap|shawa?rma|chawarma|tacos|شاورما|كباب/i, 'kebab'],
  [/poulet|chicken|دجاج/i, 'chicken'],
  [/grill|m[ée]choui|brochette|rotiss|rôtiss|braise|مشاوي|مشوي|شواء/i, 'grill'],
  [/caf[ée]|coffee|salon de th|مقهى|قهوة/i, 'coffee'],
  [/cr[êe]p|glace|p[âa]tiss|boulang|gaufre|sweet|حلويات|مثلجات/i, 'sweets'],
  [/sushi|wok|chinois|asia|japon/i, 'asian'],
  [/pasta|spaghett|italia/i, 'pasta'],
  [/couscous|tajine|chorba|rechta|كسكس|طاجين|تقليدي/i, 'couscous'],
  [/fast ?food|sandwich|snack|frite/i, 'fries'],
];

const CATEGORY_KINDS: [string, Kind][] = [
  ['Pizza', 'pizza'],
  ['Burger', 'burger'],
  ['Poisson', 'fish'],
  ['Fruits de mer', 'fish'],
  ['Asiatique', 'asian'],
  ['Turc', 'kebab'],
  ['Poulet', 'chicken'],
  ['Grill', 'grill'],
  ['Italien', 'pasta'],
  ['Traditionnel Algérien', 'couscous'],
  ['Fast Food', 'fries'],
];

export const pictureKind = (names: (string | null | undefined)[], categories: string[]): Kind =>
  NAME_HINTS.find(([pattern]) => names.some((name) => name && pattern.test(name)))?.[1] ??
  CATEGORY_KINDS.find(([category]) => categories.includes(category))?.[1] ??
  'plate';

// [background, circles on it, table]
const PALETTES = [
  ['#ffedd5', '#fed7aa', '#fdba74'],
  ['#fef3c7', '#fde68a', '#fcd34d'],
  ['#dcfce7', '#bbf7d0', '#86efac'],
  ['#e0f2fe', '#bae6fd', '#7dd3fc'],
  ['#ffe4e6', '#fecdd3', '#fda4af'],
];

const Plate = ({ children }: { children?: ReactNode }) => (
  <>
    <ellipse cx="200" cy="134" rx="92" ry="80" fill="#00000014" />
    <circle cx="200" cy="124" r="84" fill="#fff" />
    <circle cx="200" cy="124" r="64" fill="#f8fafc" stroke="#e2e8f0" strokeWidth="3" />
    {children}
  </>
);

const Steam = () => (
  <g fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" opacity="0.9">
    <path d="M172 62c-8-10 8-16 0-28M200 56c-8-10 8-16 0-28M228 62c-8-10 8-16 0-28" />
  </g>
);

const DRAWINGS: Record<Kind, ReactNode> = {
  pizza: (
    <>
      <ellipse cx="200" cy="132" rx="90" ry="84" fill="#00000014" />
      <circle cx="200" cy="122" r="84" fill="#d97706" />
      <circle cx="200" cy="122" r="72" fill="#dc2626" />
      <circle cx="200" cy="122" r="67" fill="#fcd34d" />
      {[[176, 92], [226, 88], [242, 132], [204, 160], [160, 140], [202, 120]].map(([x, y]) => (
        <g key={`${x}`}>
          <circle cx={x} cy={y} r="13" fill="#b91c1c" />
          <circle cx={x - 3} cy={y - 3} r="3" fill="#ef4444" />
        </g>
      ))}
      <g fill="#16a34a">
        <ellipse cx="200" cy="72" rx="9" ry="5" transform="rotate(-20 200 72)" />
        <ellipse cx="228" cy="158" rx="9" ry="5" transform="rotate(35 228 158)" />
        <ellipse cx="152" cy="112" rx="9" ry="5" transform="rotate(70 152 112)" />
      </g>
      <path d="M200 38v168M127 80l146 84M127 164l146-84" stroke="#b4530966" strokeWidth="2" />
    </>
  ),
  burger: (
    <>
      <ellipse cx="200" cy="196" rx="96" ry="10" fill="#00000018" />
      <path d="M116 112c0-44 38-70 84-70s84 26 84 70z" fill="#f59e0b" />
      <g fill="#fef3c7">
        {[[164, 76], [196, 62], [228, 74], [180, 94], [216, 94], [248, 94]].map(([x, y]) => (
          <ellipse key={`${x}`} cx={x} cy={y} rx="6" ry="3.5" />
        ))}
      </g>
      <path d="M110 116q15 18 30 0t30 0 30 0 30 0 30 0 30 0v10H110z" fill="#22c55e" />
      <rect x="114" y="126" width="172" height="14" rx="6" fill="#ef4444" />
      <path d="M116 140h168l-22 0-18 18-18-18z" fill="#facc15" />
      <rect x="112" y="142" width="176" height="22" rx="11" fill="#78350f" />
      <path d="M204 142h44l-22 16z" fill="#facc15" />
      <path d="M116 168h168v6c0 14-10 22-24 22H140c-14 0-24-8-24-22z" fill="#f59e0b" />
    </>
  ),
  fish: (
    <Plate>
      <path d="M134 124c22-36 84-38 108-4l28-22c4 16 4 36 0 52l-28-22c-24 34-86 32-108-4z" fill="#38bdf8" />
      <path d="M134 124c22 18 84 22 108 4-24 34-86 32-108-4z" fill="#bae6fd" />
      <path d="M176 100c8 14 8 34 0 48" fill="none" stroke="#0284c7" strokeWidth="3" />
      <g fill="none" stroke="#0284c7" strokeWidth="2.5" strokeLinecap="round">
        <path d="M194 108c5 5 5 11 0 16M210 112c5 5 5 11 0 16M226 112c4 4 4 9 0 13" />
      </g>
      <circle cx="156" cy="117" r="5" fill="#0f172a" />
      <g>
        <circle cx="222" cy="168" r="15" fill="#facc15" />
        <circle cx="222" cy="168" r="11" fill="#fef9c3" />
        <path d="M222 157v22M211 168h22M214 160l16 16M230 160l-16 16" stroke="#facc15" strokeWidth="2" />
      </g>
    </Plate>
  ),
  grill: (
    <Plate>
      {[88, 124, 160].map((y, i) => (
        <g key={y} transform={`rotate(-8 200 ${y})`}>
          <path d={`M122 ${y}h158`} stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
          {[144, 170, 196, 222, 248].map((x, j) => (
            <rect
              key={x}
              x={x - 11}
              y={y - 12}
              width="22"
              height="24"
              rx="7"
              fill={j % 2 === 0 ? '#92400e' : ['#22c55e', '#ef4444', '#facc15'][(i + j) % 3]}
            />
          ))}
        </g>
      ))}
    </Plate>
  ),
  chicken: (
    <Plate>
      <path d="M150 128c0-34 32-54 62-46 28 8 42 34 32 60-8 22-32 32-56 26-22-4-38-18-38-40z" fill="#d97706" />
      <path d="M160 120c4-18 20-30 40-28" fill="none" stroke="#fbbf24" strokeWidth="7" strokeLinecap="round" />
      <path d="M236 152l26 22" stroke="#fef3c7" strokeWidth="12" strokeLinecap="round" />
      <circle cx="268" cy="172" r="8" fill="#fef3c7" />
      <circle cx="262" cy="180" r="8" fill="#fef3c7" />
      <g fill="#22c55e">
        <ellipse cx="156" cy="168" rx="14" ry="7" transform="rotate(30 156 168)" />
        <ellipse cx="174" cy="178" rx="14" ry="7" transform="rotate(-10 174 178)" />
      </g>
    </Plate>
  ),
  kebab: (
    <>
      <ellipse cx="200" cy="208" rx="70" ry="9" fill="#00000018" />
      <path d="M150 74h100l-26 128c-2 8-46 8-48 0z" fill="#fde68a" />
      <path d="M150 74h100l-6 28H156z" fill="#f59e0b" />
      <path d="M144 76c0-16 12-24 24-22 4-14 24-20 34-10 14-8 32 0 34 14 12 0 20 8 20 18z" fill="#22c55e" />
      <g fill="#92400e">
        <rect x="158" y="54" width="30" height="16" rx="7" transform="rotate(-14 173 62)" />
        <rect x="196" y="46" width="32" height="16" rx="7" transform="rotate(10 212 54)" />
        <rect x="222" y="60" width="26" height="14" rx="6" transform="rotate(24 235 67)" />
      </g>
      <circle cx="194" cy="66" r="10" fill="#ef4444" />
      <path d="M164 128h72M169 152h62M174 176h52" stroke="#f59e0b" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  pasta: (
    <Plate>
      <g fill="none" stroke="#fbbf24" strokeWidth="7" strokeLinecap="round">
        <path d="M154 138c10-46 80-54 92-10 6 34-52 48-64 18-6-22 30-32 36-12" />
        <path d="M158 112c18-30 70-30 84 0M156 152c22 26 66 24 86-2M170 168c18 10 42 10 58 0" />
      </g>
      <path d="M176 112c4-16 42-18 50-2 6 14-10 24-26 22-16 0-28-6-24-20z" fill="#dc2626" />
      <circle cx="192" cy="110" r="10" fill="#92400e" />
      <circle cx="212" cy="116" r="10" fill="#92400e" />
      <ellipse cx="204" cy="98" rx="11" ry="6" fill="#16a34a" transform="rotate(-25 204 98)" />
    </Plate>
  ),
  asian: (
    <>
      <ellipse cx="200" cy="206" rx="66" ry="9" fill="#00000018" />
      <path d="M232 28l-34 78M256 34l-44 74" stroke="#92400e" strokeWidth="7" strokeLinecap="round" />
      <ellipse cx="200" cy="108" rx="88" ry="24" fill="#fef3c7" />
      <g fill="none" stroke="#f59e0b" strokeWidth="5" strokeLinecap="round">
        <path d="M134 108c12-12 24 10 36 0s24 10 36 0 24 10 36 0 18 6 24 0" />
        <path d="M148 98c10-8 20 8 32 0s22 8 34 0 22 6 32 0" />
      </g>
      <circle cx="160" cy="104" r="12" fill="#fff" />
      <circle cx="160" cy="104" r="6" fill="#facc15" />
      <path d="M112 110h176c0 48-34 88-88 88s-88-40-88-88z" fill="#dc2626" />
      <path d="M122 136h156" stroke="#fecaca" strokeWidth="5" strokeDasharray="12 9" />
    </>
  ),
  sweets: (
    <Plate>
      <path d="M152 150l70-70 34 70z" fill="#fef3c7" />
      <path d="M152 150h104v22H152z" fill="#f9a8d4" />
      <path d="M152 150h104v8H152z" fill="#fff" />
      <path d="M152 150l70-70 34 70z" fill="none" stroke="#f9a8d4" strokeWidth="8" strokeLinejoin="round" />
      <circle cx="220" cy="76" r="12" fill="#dc2626" />
      <path d="M220 66c2-10 8-14 14-16" fill="none" stroke="#16a34a" strokeWidth="4" strokeLinecap="round" />
    </Plate>
  ),
  coffee: (
    <>
      <Steam />
      <ellipse cx="196" cy="194" rx="96" ry="16" fill="#fff" />
      <ellipse cx="196" cy="191" rx="72" ry="9" fill="#e2e8f0" />
      <path d="M258 102c36-8 44 48-4 50" fill="none" stroke="#fff" strokeWidth="12" />
      <path d="M130 88h132v42c0 34-24 58-66 58s-66-24-66-58z" fill="#fff" />
      <ellipse cx="196" cy="88" rx="66" ry="17" fill="#f1f5f9" />
      <ellipse cx="196" cy="90" rx="56" ry="12" fill="#78350f" />
      <path d="M180 90c4-6 12-4 16 0 4-4 12-6 16 0 2 4-8 8-16 8s-18-4-16-8z" fill="#fde68a" />
    </>
  ),
  fries: (
    <>
      <ellipse cx="200" cy="208" rx="66" ry="9" fill="#00000018" />
      <g fill="#fbbf24" stroke="#f59e0b" strokeWidth="2">
        {[[148, 62, -10], [164, 44, -5], [181, 54, 3], [197, 38, -2], [213, 52, 4], [229, 44, 7], [243, 62, 11]].map(
          ([x, y, angle]) => (
            <rect key={x} x={x} y={y} width="14" height="90" rx="3" transform={`rotate(${angle} ${x + 7} 120)`} />
          )
        )}
      </g>
      <path d="M134 98c22 18 110 18 132 0l-14 104H148z" fill="#dc2626" />
      <circle cx="200" cy="158" r="22" fill="#fff" />
      <path d="M192 148v20M200 148v20M208 148v20M192 160h16M200 168v8" stroke="#dc2626" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  couscous: (
    <>
      <Steam />
      <ellipse cx="200" cy="206" rx="72" ry="9" fill="#00000018" />
      <path d="M124 124c18-44 46-58 76-58s58 14 76 58z" fill="#fcd34d" />
      <g fill="#fff7d6">
        {[[160, 100], [182, 84], [206, 78], [230, 92], [250, 110], [174, 114], [214, 106]].map(([x, y]) => (
          <circle key={`${x}`} cx={x} cy={y} r="3" />
        ))}
      </g>
      <rect x="152" y="92" width="38" height="15" rx="7" fill="#f97316" transform="rotate(-24 171 100)" />
      <rect x="206" y="88" width="38" height="15" rx="7" fill="#22c55e" transform="rotate(20 225 96)" />
      <circle cx="198" cy="106" r="13" fill="#92400e" />
      <g fill="#fde68a" stroke="#d97706">
        <circle cx="178" cy="116" r="5" />
        <circle cx="222" cy="114" r="5" />
        <circle cx="240" cy="116" r="5" />
      </g>
      <path d="M108 122h184c0 46-34 78-92 78s-92-32-92-78z" fill="#1d4ed8" />
      <path d="M116 148l14-12 14 12 14-12 14 12 14-12 14 12 14-12 14 12 14-12 14 12 14-12 14 12" fill="none" stroke="#fff" strokeWidth="5" strokeLinejoin="round" />
      <path d="M134 174h132" stroke="#facc15" strokeWidth="5" strokeLinecap="round" strokeDasharray="2 12" />
    </>
  ),
  plate: (
    <>
      <Plate>
        <circle cx="200" cy="124" r="46" fill="#fff" stroke="#e2e8f0" strokeWidth="2" />
        <path d="M200 148c-30-18-30-42-14-44 8 0 12 6 14 10 2-4 6-10 14-10 16 2 16 26-14 44z" fill="#ea580c" />
      </Plate>
      <g stroke="#64748b" strokeLinecap="round" fill="none">
        <path d="M88 72v28c0 10 20 10 20 0V72M98 72v112" strokeWidth="6" />
        <path d="M304 184V72c-16 6-18 40-14 54h14" strokeWidth="6" fill="#64748b" strokeLinejoin="round" />
      </g>
    </>
  ),
};

interface Props {
  /** Same restaurant, same colours */
  id: string;
  kind: Kind;
  className?: string;
}

export default function DefaultPicture({ id, kind, className }: Props) {
  const [background, circles, table] =
    PALETTES[[...id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % PALETTES.length];

  return (
    <svg
      // Just the drawing: it is never cut, and the background fills the rest
      viewBox="80 20 240 200"
      aria-hidden="true"
      data-picture={kind}
      className={className}
    >
      <rect x="-800" y="-400" width="2000" height="1040" fill={background} />
      <g fill={circles}>
        <circle cx="40" cy="30" r="46" />
        <circle cx="366" cy="60" r="30" />
        <circle cx="352" cy="206" r="54" />
        <circle cx="52" cy="200" r="22" />
        <circle cx="-60" cy="130" r="40" />
        <circle cx="470" cy="110" r="34" />
        <circle cx="-150" cy="40" r="26" />
        <circle cx="560" cy="190" r="48" />
      </g>
      <g fill={table}>
        <circle cx="92" cy="34" r="6" />
        <circle cx="322" cy="30" r="9" />
        <circle cx="30" cy="130" r="8" />
        <circle cx="374" cy="130" r="6" />
      </g>
      {DRAWINGS[kind]}
    </svg>
  );
}
