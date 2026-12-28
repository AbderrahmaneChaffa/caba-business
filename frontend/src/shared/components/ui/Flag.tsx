import { useState } from 'react';

/** Drapeau d'un pays, par son code à deux lettres. Windows n'affiche pas les drapeaux en caractères. */
export function Flag({ code }: { code: string }) {
  const [missing, setMissing] = useState(false);
  // « X » : devises communes à plusieurs pays, sans drapeau
  if (missing || !/^[A-WYZ][A-Z]$/.test(code)) return null;
  return (
    <img
      src={`/flags/${code}.svg`}
      alt=""
      width={21}
      height={14}
      loading="lazy"
      onError={() => setMissing(true)}
      className="h-3.5 w-[21px] rounded-[2px] object-cover ring-1 ring-black/10 dark:ring-white/15"
    />
  );
}

/** Une devise porte le pays qui l'émet dans ses deux premières lettres : EUR, CNY, TRY, AED. */
export const CurrencyFlag = ({ code }: { code: string }) => <Flag code={code.slice(0, 2)} />;
