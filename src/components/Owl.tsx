// Pöllö-hahmo: räpyttää silmiään, miettii ja ilahtuu. Koriste, joten ruudunlukija ohittaa sen.
export function Owl({ mood = 'lepo', size = 96 }: { mood?: 'lepo' | 'mietti' | 'ilo'; size?: number }) {
  return (
    <svg className={`owl ${mood}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <g className="owl-b">
        <rect x="2" y="2" width="60" height="60" rx="18" className="owl-bg" />
        <path className="owl-brow" d="M14 20 Q17 15 22 17 M50 20 Q47 15 42 17" />
        <g className="owl-eye"><circle cx="23" cy="30" r="9" /><circle className="owl-pu" cx="23" cy="30" r="4" /></g>
        <g className="owl-eye"><circle cx="41" cy="30" r="9" /><circle className="owl-pu" cx="41" cy="30" r="4" /></g>
        <path className="owl-nokka" d="M28 42 L32 48 L36 42 Z" />
      </g>
    </svg>
  );
}
